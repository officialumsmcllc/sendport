
import dns from "dns/promises";
import type { DnsVerificationResult, DnsDiagnosticReport } from "@/types/dns";
export type { DnsVerificationResult, DnsDiagnosticReport } from "@/types/dns";

/**
 * Detects the user's primary DNS provider by inspecting NS records via DoH.
 */
export async function detectDnsProvider(domain: string): Promise<{ name: string; icon: string }> {
  try {
    const res = await fetch(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=NS`,
      {
        headers: { Accept: "application/dns-json" },
        cache: "no-store",
        signal: AbortSignal.timeout(3500),
      }
    );
    if (res.ok) {
      const data = await res.json();
      const nsList = (data.Answer || [])
        .map((a: any) => String(a.data || "").toLowerCase())
        .join(" ");

      if (nsList.includes("dns-parking.com") || nsList.includes("hostinger")) {
        return { name: "Hostinger", icon: "hostinger" };
      }
      if (nsList.includes("cloudflare")) {
        return { name: "Cloudflare", icon: "cloudflare" };
      }
      if (nsList.includes("domaincontrol.com") || nsList.includes("godaddy")) {
        return { name: "GoDaddy", icon: "godaddy" };
      }
      if (nsList.includes("registrar-servers.com") || nsList.includes("namecheap")) {
        return { name: "Namecheap", icon: "namecheap" };
      }
      if (nsList.includes("awsdns")) {
        return { name: "AWS Route 53", icon: "aws" };
      }
      if (nsList.includes("googledomains") || nsList.includes("cloud-dns")) {
        return { name: "Google Cloud DNS", icon: "google" };
      }
      if (nsList.includes("bluehost")) {
        return { name: "Bluehost", icon: "bluehost" };
      }
      if (nsList.includes("hostgator")) {
        return { name: "HostGator", icon: "hostgator" };
      }
    }
  } catch {}
  return { name: "Your DNS Provider (Hostinger / Cloudflare / GoDaddy / Namecheap)", icon: "dns" };
}

/**
 * Resolves TXT records with fallback to Cloudflare & Google DNS-over-HTTPS (DoH)
 * to bypass local container DNS caching delays or UDP 53 drops.
 */
async function resolveTxtWithFallback(hostname: string): Promise<string[]> {
  const results: string[] = [];
  let answered = false;

  // Tier 1: Local Node.js DNS resolver
  try {
    const txtRecords = await dns.resolveTxt(hostname);
    answered = true;
    for (const chunk of txtRecords) {
      results.push(chunk.join(""));
    }
  } catch (err) {
    answered = ["ENODATA", "ENOTFOUND"].includes((err as NodeJS.ErrnoException).code || "");
    // Fallback to DoH
  }

  // Tier 2: Cloudflare DoH API (real-time global lookup)
  if (results.length === 0) {
    try {
      const response = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=TXT`,
        {
          headers: { Accept: "application/dns-json" },
          cache: "no-store",
          signal: AbortSignal.timeout(3500),
        }
      );
      if (response.ok) {
        const data = await response.json();
        if (data.Status === 0 || data.Status === 3) answered = true;
        if (data.Answer && Array.isArray(data.Answer)) {
          for (const item of data.Answer) {
            if (item.type === 16 && item.data) {
              results.push(item.data.replace(/"\s*"/g, "").replace(/^"|"$/g, "").replace(/\\"/g, '"'));
            }
          }
        }
      }
    } catch {}
  }

  // Tier 3: Google DoH API Fallback
  if (results.length === 0) {
    try {
      const gRes = await fetch(
        `https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=TXT`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (gRes.ok) {
        const data = await gRes.json();
        if (data.Status === 0 || data.Status === 3) answered = true;
        if (data.Answer && Array.isArray(data.Answer)) {
          for (const item of data.Answer) {
            if (item.type === 16 && item.data) {
              results.push(item.data.replace(/"\s*"/g, "").replace(/^"|"$/g, "").replace(/\\"/g, '"'));
            }
          }
        }
      }
    } catch {}
  }

  if (!answered && !results.length) throw new Error("DNS temporarily unavailable");
  return results;
}

/**
 * Verifies DKIM, SPF, DMARC, and MX records for a customer domain.
 * Enforces RFC 7208 single SPF record rule and auto-generates merged records when conflicts exist.
 */
export function matchesDkim(records: string[], expected: string) {
  const keys = records.filter(r => /(?:^|;)\s*p=/i.test(r));
  const value = (r: string) => r.match(/(?:^|;)\s*p=([^;]*)/i)?.[1].replace(/\s/g, "");
  const wanted = value(expected) ?? expected.replace(/\s/g, "");
  return !!wanted && keys.length === 1 && value(keys[0]) === wanted &&
    !/(?:^|;)\s*k=(?!rsa\s*(?:;|$))/i.test(keys[0]);
}

export function senderSpf(records: string[]) {
  const terms = records[0]?.trim().split(/\s+/).slice(1) ?? [];
  const end = terms.findIndex(t => /^[+?~-]?all$/i.test(t));
  const active = end < 0 ? terms : terms.slice(0, end);
  const authorized = records.length === 1 && active.some(t =>
    /^\+?(?:include:(?:mail\.)?getsendport\.com\.?|ip4:165\.140\.241\.63(?:\/32)?)$/i.test(t));
  const suggestion = records.length > 1 ? "" : authorized ? records[0] :
    ["v=spf1", "include:mail.getsendport.com", ...(records.length ? terms : ["~all"])].join(" ");
  return { authorized, suggestion };
}

export async function verifyDomainDns(
  domainName: string,
  dkimSelector: string = "sendport",
  expectedPublicKey: string = ""
): Promise<DnsVerificationResult> {
  const cleanDomain = domainName.trim().toLowerCase();
  const dkimHostname = `${dkimSelector}._domainkey.${cleanDomain}`;
  const dmarcHostname = `_dmarc.${cleanDomain}`;

  const result: DnsVerificationResult = {
    domain: cleanDomain,
    isDkimValid: false,
    isSpfValid: false,
    isDmarcValid: false,
    isMxValid: false,
    allValid: false,
    multipleSpfDetected: false,
    recordsFound: {},
    errors: [],
  };

  try {
    // 1. Verify DKIM TXT Record
    const dkimRecords = await resolveTxtWithFallback(dkimHostname);
    result.recordsFound.dkim = dkimRecords;
    result.isDkimValid = matchesDkim(dkimRecords, expectedPublicKey);

    // 2. Deep SPF Record Verification & RFC 7208 Conflict Detection
    const rootTxtRecords = await resolveTxtWithFallback(cleanDomain);
    const spfRecords = rootTxtRecords.filter((r) => /^v=spf1(?:\s|$)/i.test(r.trim()));
    result.recordsFound.spf = spfRecords;

    const spf = senderSpf(spfRecords);
    result.isSpfValid = spf.authorized;
    result.multipleSpfDetected = spfRecords.length > 1;
    result.suggestedMergedSpf = spf.suggestion;
    if (!spf.authorized) result.spfWarning = "Open DNS setup to review your SPF record.";

    // 3. Verify DMARC TXT Record on _dmarc.domain.com (RFC 7489 Single Record Compliance)
    const dmarcRecords = await resolveTxtWithFallback(dmarcHostname);
    result.recordsFound.dmarc = dmarcRecords;

    const dmarcMatches = dmarcRecords.filter((record) => record.includes("v=DMARC1"));

    if (dmarcMatches.length > 1) {
      result.multipleDmarcDetected = true;
      result.isDmarcValid = false;
      result.dmarcWarning = `CRITICAL DELIVERABILITY ALERT: Multiple DMARC records detected on ${dmarcHostname} (${dmarcMatches.length} records found). RFC 7489 Section 6.6.3 strictly dictates that having more than 1 DMARC record causes Google, Yahoo, and Microsoft to treat DMARC as failed (PermError), which immediately routes ALL your emails to the recipient's Spam folder! You must remove the duplicate records from your DNS provider and leave only ONE.`;
      result.suggestedMergedDmarc = "v=DMARC1; p=none; sp=none; rua=mailto:dmarc@getsendport.com; aspf=r; adkim=r";
    } else if (dmarcMatches.length === 1) {
      result.isDmarcValid = true;
    }

    // 4. Verify BIMI TXT Record on default._bimi.domain.com
    const bimiHostname = `default._bimi.${cleanDomain}`;
    let isBimiValid = false;
    let bimiWarning: string | undefined;
    const bimiRecords = await resolveTxtWithFallback(bimiHostname);
    result.recordsFound.bimi = bimiRecords;

    const bimiMatch = bimiRecords.find((r) => r.toLowerCase().includes("v=bimi1"));
    if (bimiMatch) {
      // Check DMARC strictness (must be quarantine or reject for Google/Yahoo to honor BIMI)
      const dmarcRec = dmarcMatches[0] || "";
      const isStrictDmarc = /p=\s*(quarantine|reject)\b/i.test(dmarcRec);
      if (!isStrictDmarc) {
        bimiWarning = "BIMI record detected, but DMARC policy is 'p=none'. Gmail and Yahoo require 'p=quarantine' or 'p=reject' for the verified brand logo to display.";
      } else {
        isBimiValid = true;
      }
    }
    result.isBimiValid = isBimiValid;
    result.bimiWarning = bimiWarning;

    // 5. Check MX record (optional or inbound)
    try {
      const mxRecords = await dns.resolveMx(cleanDomain);
      result.recordsFound.mx = mxRecords.map((m) => `${m.priority} ${m.exchange}`);
      result.isMxValid = mxRecords.length > 0;
    } catch {
      result.isMxValid = true; // Not strictly blocking if user only sends
    }

    result.allValid =
      result.isDkimValid &&
      result.isSpfValid &&
      !result.multipleSpfDetected &&
      !result.multipleDmarcDetected;
  } catch (error: any) {
    result.errors?.push(error.message || "DNS check failed");
  }

  return result;
}

/**
 * Deep, client-facing DNS health inspection.
 * Detects conflicts, nameserver provider, and produces exact step-by-step remediation instructions.
 */
export async function inspectDomainDnsHealth(
  domainName: string,
  dkimSelector: string = "sendport",
  expectedPublicKey: string = ""
): Promise<DnsDiagnosticReport> {
  const cleanDomain = domainName.trim().toLowerCase();
  const dkimHostname = `${dkimSelector}._domainkey.${cleanDomain}`;
  const dmarcHostname = `_dmarc.${cleanDomain}`;
  const bimiHostname = `default._bimi.${cleanDomain}`;

  // 1. Detect DNS Provider
  const dnsProvider = await detectDnsProvider(cleanDomain);

  // 2. Fetch all DNS records in parallel via high-availability DoH
  const [rootTxtRecords, dkimRecords, dmarcRecords, bimiRecords, mxRecordsRaw] = await Promise.all([
    resolveTxtWithFallback(cleanDomain),
    resolveTxtWithFallback(dkimHostname),
    resolveTxtWithFallback(dmarcHostname),
    resolveTxtWithFallback(bimiHostname),
    dns.resolveMx(cleanDomain).catch(() => []),
  ]);

  // 3. SPF Analysis
  const spfRecords = rootTxtRecords.filter((r) => /^v=spf1(?:\s|$)/i.test(r.trim()));
  const multipleSpf = spfRecords.length > 1;
  let spfStatus: "PASS" | "CONFLICT_MULTIPLE" | "MISSING" | "UNAUTHORIZED" = "MISSING";
  const {authorized, suggestion: suggestedMergedSpf} = senderSpf(spfRecords);
  spfStatus = multipleSpf ? "CONFLICT_MULTIPLE" : authorized ? "PASS" : spfRecords.length ? "UNAUTHORIZED" : "MISSING";
  const spfWarning = multipleSpf ? "Combine your SPF records into one before adding Sendport." :
    authorized ? undefined : spfRecords.length ? "Update your existing SPF record." : "Add an SPF record.";
  const spfSteps = spfWarning ? [spfWarning] : [];

  // 4. DKIM Analysis
  let dkimStatus: "PASS" | "MISSING" | "MISMATCH" = "MISSING";
  let dkimWarning: string | undefined;
  const dkimSteps: string[] = [];

  const validDkimRecord = matchesDkim(dkimRecords, expectedPublicKey);
  if (validDkimRecord) {
    dkimStatus = "PASS";
  } else if (dkimRecords.length > 0) {
    dkimStatus = "MISMATCH";
    dkimWarning = `DKIM record found at ${dkimHostname}, but the public key does not match SendPort's 2048-bit RSA key.`;
    dkimSteps.push(`Update the TXT record at host '${dkimHostname}'.`);
    dkimSteps.push(`Set Value to SendPort's 2048-bit RSA public key.`);
  } else {
    dkimStatus = "MISSING";
    dkimWarning = `No DKIM record found at '${dkimHostname}'.`;
    dkimSteps.push(`Add a new TXT record on ${dnsProvider.name}.`);
    dkimSteps.push(`Host/Name: ${dkimSelector}._domainkey`);
    dkimSteps.push(`Value: SendPort 2048-bit RSA Public Key.`);
  }

  // 5. DMARC Analysis
  const dmarcMatches = dmarcRecords.filter((r) => r.includes("v=DMARC1"));
  const multipleDmarc = dmarcMatches.length > 1;
  let dmarcStatus: "PASS" | "CONFLICT_MULTIPLE" | "MISSING" = "MISSING";
  let dmarcWarning: string | undefined;
  let suggestedMergedDmarc = "v=DMARC1; p=none; sp=none; rua=mailto:dmarc@getsendport.com; aspf=r; adkim=r";
  let dmarcPolicy = "none";
  const dmarcSteps: string[] = [];

  if (multipleDmarc) {
    dmarcStatus = "CONFLICT_MULTIPLE";
    dmarcWarning = `FATAL DELIVERABILITY CONFLICT: Multiple DMARC records (${dmarcMatches.length}) found at ${dmarcHostname}. RFC 7489 Section 6.6.3 dictates that having more than 1 DMARC record causes Google and Yahoo to fail DMARC (PermError), routing 100% of your emails to Spam.`;
    dmarcSteps.push(`Open your DNS manager on ${dnsProvider.name}.`);
    dmarcSteps.push(`Delete all duplicate TXT records at host '_dmarc'.`);
    dmarcSteps.push(`Keep only ONE record with value: ${suggestedMergedDmarc}`);
  } else if (dmarcMatches.length === 1) {
    dmarcStatus = "PASS";
    suggestedMergedDmarc = dmarcMatches[0];
    const polMatch = dmarcMatches[0].match(/p=([a-zA-Z]+)/);
    if (polMatch) dmarcPolicy = polMatch[1];
  } else {
    dmarcStatus = "MISSING";
    dmarcWarning = `No DMARC record found at '${dmarcHostname}'. Gmail requires DMARC for bulk sending.`;
    dmarcSteps.push(`Add a new TXT record on ${dnsProvider.name}.`);
    dmarcSteps.push(`Host/Name: _dmarc`);
    dmarcSteps.push(`Value: ${suggestedMergedDmarc}`);
  }

  // 6. BIMI Analysis (Verified Inbox Avatar)
  const isDmarcStrict = dmarcPolicy.toLowerCase() === "quarantine" || dmarcPolicy.toLowerCase() === "reject";
  const bimiMatches = bimiRecords.filter((r) => r.toLowerCase().includes("v=bimi1"));
  let bimiStatus: "PASS" | "DMARC_INSUFFICIENT" | "MISSING" | "INVALID_SVG" = "MISSING";
  let bimiLogoUrl: string | undefined;
  let bimiWarning: string | undefined;
  const bimiSteps: string[] = [];

  if (bimiMatches.length > 0) {
    const rawBimi = bimiMatches[0];
    const lMatch = rawBimi.match(/l=([^;]+)/i);
    if (lMatch) bimiLogoUrl = lMatch[1].trim();

    if (!isDmarcStrict) {
      bimiStatus = "DMARC_INSUFFICIENT";
      bimiWarning = `BIMI record detected at '${bimiHostname}', but your DMARC policy is 'p=${dmarcPolicy}'. Gmail and Yahoo mandate strict 'p=quarantine' or 'p=reject' before rendering verified brand logos in the recipient's inbox.`;
      bimiSteps.push(`Upgrade DMARC policy on ${dnsProvider.name} to: v=DMARC1; p=quarantine; rua=mailto:dmarc@getsendport.com`);
    } else {
      bimiStatus = "PASS";
    }
  } else {
    bimiStatus = "MISSING";
    bimiSteps.push(`Upload your brand logo SVG in SendPort's BIMI manager.`);
    bimiSteps.push(`Add a TXT record at host 'default._bimi' with value: v=BIMI1; l=https://getsendport.com/api/v1/domains/bimi/${cleanDomain}/logo.svg;`);
  }

  // 7. MX Records
  const mxList = Array.isArray(mxRecordsRaw)
    ? mxRecordsRaw.map((m: any) => `${m.priority} ${m.exchange}`)
    : [];

  // 8. Calculate Health Score
  let score = 100;
  if (multipleSpf) score -= 40;
  else if (spfStatus === "MISSING") score -= 30;
  else if (spfStatus === "UNAUTHORIZED") score -= 25;

  if (dkimStatus === "MISSING") score -= 35;
  else if (dkimStatus === "MISMATCH") score -= 20;

  if (multipleDmarc) score -= 35;
  else if (dmarcStatus === "MISSING") score -= 15;

  score = Math.max(0, Math.min(100, score));

  const hasFatalConflict = multipleSpf || multipleDmarc;
  let healthStatus: "EXCELLENT" | "CRITICAL_CONFLICT" | "ACTION_REQUIRED" = "ACTION_REQUIRED";
  if (hasFatalConflict) {
    healthStatus = "CRITICAL_CONFLICT";
  } else if (score === 100) {
    healthStatus = "EXCELLENT";
  }

  let summary = "Your domain DNS authentication is healthy and fully deliverability-ready.";
  if (hasFatalConflict) {
    summary = `CRITICAL CONFLICT DETECTED on ${dnsProvider.name}: Duplicate SPF/DMARC records are actively causing Google and Yahoo to block your emails. Follow the fix instructions below.`;
  } else if (score < 100) {
    summary = "One or more DNS records are pending or incomplete. Update your DNS to ensure 100% inbox placement.";
  }

  return {
    domain: cleanDomain,
    dnsProvider,
    healthScore: score,
    healthStatus,
    hasFatalConflict,
    rootTxtRecords,
    spf: {
      status: spfStatus,
      recordsFound: spfRecords,
      multipleDetected: multipleSpf,
      authorized: spfStatus === "PASS",
      suggestedMergedRecord: suggestedMergedSpf,
      warningMessage: spfWarning,
      stepByStepFix: spfSteps,
    },
    dkim: {
      status: dkimStatus,
      selector: dkimSelector,
      hostname: dkimHostname,
      recordsFound: dkimRecords,
      publicKeyMatches: dkimStatus === "PASS",
      warningMessage: dkimWarning,
      stepByStepFix: dkimSteps,
    },
    dmarc: {
      status: dmarcStatus,
      hostname: dmarcHostname,
      recordsFound: dmarcRecords,
      multipleDetected: multipleDmarc,
      policy: dmarcPolicy,
      isStrictPolicy: isDmarcStrict,
      suggestedMergedRecord: suggestedMergedDmarc,
      warningMessage: dmarcWarning,
      stepByStepFix: dmarcSteps,
    },
    bimi: {
      status: bimiStatus,
      selector: "default",
      hostname: bimiHostname,
      logoUrl: bimiLogoUrl,
      recordsFound: bimiRecords,
      warningMessage: bimiWarning,
      stepByStepFix: bimiSteps,
      isDmarcStrict,
    },
    mx: {
      status: mxList.length > 0 ? "CONFIGURED" : "OPTIONAL_PENDING",
      recordsFound: mxList,
    },
    summary,
  };
}
