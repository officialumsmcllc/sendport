import crypto from "crypto";
import nodemailer from "nodemailer";
import { prisma } from "@/lib/db/prisma";
import { dispatchWebhookEvents } from "@/lib/webhooks/dispatcher";
import { siteConfig } from "@/lib/config/site";
import { dispatchDirectToMx } from "@/lib/email/direct-mx";
import { generatePlainTextFromHtml } from "@/lib/deliverability/spam-checker";
import { Prisma, type EmailLog } from "@prisma/client";
import { validateEmailAddress } from "./validator";
import { reserve } from "@/lib/payments/entitlements";
import { mtaConfig } from "./mta";

/**
 * Detects whether a delivery rejection is a true permanent hard bounce (e.g. non-existent mailbox).
 * Policy, SPF/DKIM/DMARC, PTR, or reputation errors must NEVER be treated as hard bounces,
 * because the recipient's mailbox is completely active and legitimate.
 */
function detectHardBounce(errText: any): string | null {
  if (!errText) return null;
  const lower = (typeof errText === "string" ? errText : String(errText)).toLowerCase();

  // 1. Policy, authentication, PTR/rDNS, IP reputation, or spam blocks are NOT recipient hard bounces!
  // Allowing these through enables fallback cascade (Hostinger Enterprise Engine / SMTP Relay)
  const isPolicyOrAuth =
    lower.includes("5.7.") ||
    lower.includes("5.7.1") ||
    lower.includes("5.7.26") ||
    lower.includes("spf") ||
    lower.includes("dkim") ||
    lower.includes("dmarc") ||
    lower.includes("ptr") ||
    lower.includes("reverse dns") ||
    lower.includes("reputation") ||
    lower.includes("spamhaus") ||
    lower.includes("unsolicited") ||
    lower.includes("blocked") ||
    lower.includes("blacklist") ||
    lower.includes("rate limit") ||
    lower.includes("throttled") ||
    lower.includes("greylist");

  if (isPolicyOrAuth) {
    return null; // Do NOT stop cascade! Allow fallback engines to attempt delivery.
  }

  // 2. Genuine non-existent recipient mailboxes (RFC 3463 5.1.1)
  if (
    lower.includes("5.1.1") ||
    lower.includes("nosuchuser") ||
    lower.includes("no such user") ||
    lower.includes("user unknown") ||
    lower.includes("mailbox not found") ||
    lower.includes("recipient not found") ||
    lower.includes("invalid recipient") ||
    lower.includes("recipient address rejected: user unknown") ||
    lower.includes("does not exist")
  ) {
    return "Recipient mailbox does not exist (550 5.1.1 NoSuchUser)";
  }

  return null;
}

export interface SendEmailOptions {
  workspaceId: string;
  from: string; // e.g. "Muhammad Umar <hello@officialum1.com>"
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
  trackOpens?: boolean;
  trackClicks?: boolean;
  headers?: Record<string, string>;
  attachments?: Array<{
    filename: string;
    content: string; // canonical base64
    contentType?: string;
  }>;
}

export interface SendEmailResult {
  ids: string[];
  id: string; // msg_89f41b2c
  from: string;
  to: string[];
  status: "queued" | "delivered" | "failed";
  createdAt: string;
  error?: string;
}

/**
 * Extracts pure email and domain from a From header (e.g. "Name <email@domain.com>")
 */
export function parseFromHeader(from: string): { name?: string; email: string; address: string; domain: string } {
  const match = from.match(/(?:(.*?)<)?([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})>?/);
  if (!match) {
    const clean = from.trim();
    return { email: clean, address: clean, domain: from.split("@")[1] || "" };
  }
  const email = match[2].trim().toLowerCase();
  return {
    name: match[1]?.trim().replace(/^["']|["']$/g, ""),
    email,
    address: email,
    domain: match[2].split("@")[1].toLowerCase(),
  };
}

async function authorizeSender(options: SendEmailOptions, recipients: string[], senderDomain: string, campaign: boolean) {
  // 1. Strictly verify that the domain belongs to this user's workspace & prevent domain spoofing
  const normalizedDomain = senderDomain.toLowerCase().trim();

  // Find domain belonging to this workspace or associated user memberships
  let domainRecord = await prisma.domain.findFirst({
    where: {
      name: { equals: normalizedDomain, mode: "insensitive" },
      OR: [
        { workspaceId: options.workspaceId },
        { workspace: { members: { some: { workspaceId: options.workspaceId } } } },
      ],
    },
  });

  // Fallback: If sending from a subdomain (e.g. mail.brand.com), check if parent domain (brand.com) is verified
  if (!domainRecord && normalizedDomain.includes(".")) {
    const parts = normalizedDomain.split(".");
    if (parts.length > 2) {
      const parentDomain = parts.slice(1).join(".");
      domainRecord = await prisma.domain.findFirst({
        where: {
          name: { equals: parentDomain, mode: "insensitive" },
          OR: [
            { workspaceId: options.workspaceId },
            { workspace: { members: { some: { workspaceId: options.workspaceId } } } },
          ],
        },
      });
    }
  }

  const isPlatformCoreDomain = normalizedDomain === "getsendport.com";
  if (isPlatformCoreDomain) {
    // Platform administrators can send anywhere from @getsendport.com
    const workspace = options.workspaceId
      ? await prisma.workspace.findUnique({
          where: { id: options.workspaceId },
          include: { members: { include: { user: { select: { role: true, email: true } } } } },
        })
      : null;

    const isPlatformAdmin = workspace?.members.some((m) => m.user.role === "ADMIN");
    if (!isPlatformAdmin) {
      // Sandbox testing: Non-admins can test send from @getsendport.com ONLY to their own registered account email
      const memberEmails = workspace?.members.map((m) => m.user.email.toLowerCase().trim()) || [];
      const isInternalSandboxTest = recipients.every((r) => memberEmails.includes(r.toLowerCase().trim()));

      if (campaign || !isInternalSandboxTest) {
        throw new Error(
          `Unauthorized sender domain: Dispatching from "@getsendport.com" to external recipients is restricted. Please add and verify your custom domain in Dashboard > Domains to send emails to any destination.`
        );
      }
    }
  } else {
    if (!domainRecord) {
      throw new Error(
        `Domain "${senderDomain}" is not added to your Sendport account. Please add and verify your domain in Dashboard > Domains before sending.`
      );
    }

    if (domainRecord.status?.toUpperCase() !== "VERIFIED") {
      throw new Error(
        `Domain "${senderDomain}" DNS records are pending verification. Please verify DKIM & SPF records in Dashboard > Domains before sending.`
      );
    }
  }

  return domainRecord;
}

function renderMessage(options: SendEmailOptions, workspacePlan: string, senderDomain: string, openToken: string, clickToken: string) {
  const appUrl = siteConfig.url;

  // 3. Tracking Injection & Viral Badge
  let processedHtml = options.html || `<p>${options.text || ""}</p>`;

  // 3a. Viral Attribution Badge (STARTER plan only)
  // Appends a clean, high-converting "Delivered with ⚡ Sendport" footer badge
  if (workspacePlan === "STARTER") {
    const viralBadgeHtml = `
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top: 36px; padding-top: 18px; border-top: 1px solid #e2e8f0;">
  <tr>
    <td align="center" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 11px; color: #94a3b8; text-align: center;">
      Delivered with <a href="https://getsendport.com/?ref=badge" target="_blank" style="color: #0284c7; font-weight: 700; text-decoration: none;">⚡ Sendport</a> &bull; Developer Email Infrastructure
    </td>
  </tr>
</table>`;
    if (processedHtml.includes("</body>")) {
      processedHtml = processedHtml.replace("</body>", `${viralBadgeHtml}</body>`);
    } else {
      processedHtml += viralBadgeHtml;
    }
  }

  // 3b. Anti-Spam & Deliverability Protection:
  // Google & Yahoo (2024/2026 Sender Policy) aggressively flag unaligned cross-domain tracking pixels
  // (e.g. inserting getsendport.com tracking image inside an email sent from a custom domain like iptvsmart.us)
  // as phishing / spoofing, resulting in "550 5.7.1 low domain reputation / suspicious sender" gateway blocks.
  // We only inject tracking pixels & click proxies if the sender domain matches the app domain,
  // or if explicitly aligned to guarantee 100% primary inbox deliverability to Gmail & Yahoo.
  let appHost = "getsendport.com";
  try {
    appHost = new URL(appUrl).hostname.toLowerCase();
  } catch {}
  const isAlignedDomain = senderDomain === appHost;

  if (options.trackOpens && isAlignedDomain) {
    const trackingPixel = `<img src="${appUrl}/api/track/open/${openToken}" width="1" height="1" style="display:none !important;" alt="" />`;
    if (processedHtml.includes("</body>")) {
      processedHtml = processedHtml.replace("</body>", `${trackingPixel}</body>`);
    } else {
      processedHtml += trackingPixel;
    }
  }

  if (options.trackClicks && isAlignedDomain) {
    // Rewrite <a href="..."> links to proxy through /api/track/click/:token?url=...
    processedHtml = processedHtml.replace(
      /<a\s+(?:[^>]*?\s+)?href=["']([^"']+)["']([^>]*)>/gi,
      (match, originalUrl, rest) => {
        if (originalUrl.startsWith("#") || originalUrl.startsWith("mailto:") || originalUrl.includes("/api/track/")) {
          return match;
        }
        const encodedUrl = encodeURIComponent(originalUrl);
        const proxiedUrl = `${appUrl}/api/track/click/${clickToken}?url=${encodedUrl}`;
        return `<a href="${proxiedUrl}"${rest}>`;
      }
    );
  }

  // 3b. Automatic Plain Text Generation (Protects against SpamAssassin HTML_ONLY penalty)
  const plainTextBody = options.text || generatePlainTextFromHtml(processedHtml);

  return { processedHtml, plainTextBody };
}

type Campaign = { audienceId: string; fromName?: string; fromEmail: string; requestKey: string };
type Details = Pick<SendEmailOptions, "headers" | "replyTo" | "attachments">;
type Contact = { email: string; firstName?: string | null; lastName?: string | null };

export function validateAttachments(files: SendEmailOptions["attachments"]) {
  if (files === undefined) return;
  if (!Array.isArray(files) || files.length > 30) throw new Error("Invalid attachment list.");
  let size = 0;
  for (const file of files) {
    if (!file || typeof file.filename !== "string" || !file.filename.trim() || /[\r\n/\\"]/.test(file.filename) ||
        (file.contentType != null && !/^[\w.+-]+\/[\w.+-]+$/.test(file.contentType)) ||
        typeof file.content !== "string" || file.content.length > 14_000_000) throw new Error("Invalid attachment.");
    const bytes = Buffer.from(file.content, "base64");
    size += bytes.length;
    if (bytes.toString("base64") !== file.content || size > 10 * 1024 * 1024) throw new Error("Expected base64 attachments up to 10 MiB total.");
  }
}

export async function enqueue(options: SendEmailOptions, campaign?: Campaign) {
  validateAttachments(options.attachments);
  if (process.env.MTA_SERVER_URL || process.env.MTA_SECRET_KEY) mtaConfig();
  else if (!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) && process.env.ENABLE_RENDER_DIRECT_MX !== "true") {
    throw new Error("Mail transport is not configured.");
  }
  const { workspaceId, from, subject, headers, replyTo, attachments } = options;
  if (!workspaceId || !from || !subject || /[\r\n]/.test(from + subject + (replyTo || ""))) throw new Error("Invalid message headers.");
  for (const [key, value] of Object.entries(headers || {})) {
    if (!/^[\w-]+$/.test(key) || typeof value !== "string" || /[\r\n]/.test(value) ||
        /^(?:from|to|bcc|cc|subject|message-id|dkim-signature|list-unsubscribe(?:-post)?)$/i.test(key)) throw new Error("Invalid custom header.");
  }
  const { domain: senderDomain } = parseFromHeader(from);
  const input = Array.isArray(options.to) ? options.to : [options.to];
  const recipients = [...new Set(input.map(addr => addr.trim().toLowerCase()))];
  if (options.attachments?.length && recipients.length > 1) {
    const size = options.attachments.reduce((n, file) => n + file.content.length, 0);
    if (size * recipients.length > 64 * 1024 * 1024) throw new Error("Combined attachment copies exceed 64 MiB.");
  }
  if (!campaign && (!recipients.length || recipients.some(addr => !validateEmailAddress(addr).isValid))) throw new Error("Invalid recipient.");

  // Validate the sender once per submission, including the complete sandbox audience.
  const domainRecord = await authorizeSender(options, recipients, senderDomain, Boolean(campaign));
  const details = JSON.parse(JSON.stringify({ headers, replyTo, attachments }));
  return prisma.$transaction(async db => {
    // Serialize campaign replays before reading the audience or reserving credits.
    await db.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${workspaceId} FOR UPDATE`;
    let contacts: Contact[] = recipients.map(email => ({ email }));
    if (campaign) {
      const previous = await db.broadcastBlast.findUnique({
        where: { workspaceId_requestKey: { workspaceId, requestKey: campaign.requestKey } },
      });
      if (previous) {
        if (previous.audienceId !== campaign.audienceId || previous.subject !== subject || previous.htmlContent !== options.html ||
            previous.fromEmail !== campaign.fromEmail || previous.fromName !== (campaign.fromName || null)) {
          throw new Error("That request key belongs to a different campaign.");
        }
        return { blast: previous, jobs: [] };
      }
      const audience = await db.audience.findFirstOrThrow({
        where: { id: campaign.audienceId, workspaceId },
        select: { contacts: { where: { unsubscribed: false }, select: { email: true, firstName: true, lastName: true } } },
      });
      contacts = [...new Map(audience.contacts.map(c => [c.email.trim().toLowerCase(), c])).values()];
    }
    const suppressions = await db.suppression.findMany({
      where: { workspaceId, ...(campaign ? {} : { email: { in: recipients, mode: "insensitive" as const } }) }, select: { email: true },
    });
    const blocked = new Set(suppressions.map(s => s.email.toLowerCase()));
    if (!campaign && blocked.size) throw new Error("A recipient is suppressed.");
    contacts = contacts.filter(c => validateEmailAddress(c.email).isValid && !blocked.has(c.email.trim().toLowerCase()));
    if (!contacts.length) throw new Error("No eligible recipients.");
    const plan = await reserve(db, workspaceId, contacts.length);
    const blast = campaign ? await db.broadcastBlast.create({ data: {
      ...campaign, workspaceId, subject, htmlContent: options.html || "", status: "SENDING", totalRecipients: contacts.length,
    } }) : null;
    const jobs = contacts.map(c => {
      const to = c.email.trim().toLowerCase();
      const messageId = "msg_" + crypto.randomBytes(16).toString("hex");
      const openToken = crypto.randomUUID(), clickToken = crypto.randomUUID();
      const html = campaign ? options.html?.replace(/{{\s*(first_name|last_name|email)\s*}}/gi,
        (_, tag) => ({ first_name: c.firstName, last_name: c.lastName, email: to } as Record<string, string>)[tag.toLowerCase()] || "") : options.html;
      const { processedHtml, plainTextBody } = renderMessage({ ...options, html }, plan, senderDomain, openToken, clickToken);
      return { workspaceId, domainId: domainRecord?.id, campaignId: blast?.id, messageId, from, to, subject,
        htmlBody: processedHtml, textBody: plainTextBody, status: "QUEUED", openToken, clickToken,
        unsubscribeToken: crypto.randomUUID(), deliveryData: details, dkimSigned: false,
        nextAttemptAt: new Date(Date.now() + (!campaign && contacts.length === 1 ? 30000 : 0)) };
    });
    // Keep each INSERT below Postgres' bind parameter limit.
    for (let i = 0; i < jobs.length; i += 500) await db.emailLog.createMany({ data: jobs.slice(i, i + 500) });
    return { jobs, blast };
  }, { maxWait: 10000, timeout: 60000 });
}

export async function sendEmailEngine(options: SendEmailOptions): Promise<SendEmailResult> {
  const { jobs } = await enqueue(options);
  const first = jobs[0];
  // A multi-recipient envelope is accepted atomically. Never make callers retry successful siblings.
  const outcome = jobs.length === 1 ? await runDelivery(first.messageId).catch(err => {
    console.error("Immediate delivery interrupted. The worker will recover the job.", first.messageId, err);
    return null;
  }) : null;
  return { id: first.messageId, ids: jobs.map(j => j.messageId), from: first.from, to: jobs.map(j => j.to),
    status: outcome?.status === "suppressed" ? "failed" : outcome?.status || "queued", error: outcome?.error, createdAt: new Date().toISOString() };
}

type Outcome = { status: "delivered" | "queued" | "failed" | "suppressed"; error?: string; signed?: boolean };
const maxAttempts = 6;

export async function runDelivery(messageId?: string): Promise<Outcome | null> {
  const now = new Date(), leaseId = crypto.randomUUID();
  const due: Prisma.EmailLogWhereInput = messageId
    ? { messageId, status: "QUEUED", attempts: 0, nextAttemptAt: { not: null } }
    : { status: { in: ["QUEUED", "SENDING"] }, nextAttemptAt: { lte: now } };
  const candidate = await prisma.emailLog.findFirst({ where: due, orderBy: { nextAttemptAt: "asc" }, select: { id: true } });
  if (!candidate) return null;
  const claim = await prisma.emailLog.updateMany({ where: { ...due, id: candidate.id },
    data: { status: "SENDING", leaseId, nextAttemptAt: new Date(+now + 300000), attempts: { increment: 1 } } });
  if (!claim.count) return null;
  const job = await prisma.emailLog.findUniqueOrThrow({ where: { id: candidate.id },
    include: { campaign: { select: { status: true, audienceId: true } } } });
  const { workspaceId, campaign, campaignId, to, subject, from } = job;
  const blocked = await prisma.suppression.findFirst({ where: { workspaceId, email: { equals: to, mode: "insensitive" } } });
  let outcome: Outcome;
  if (job.leaseId !== leaseId) return null;
  if (blocked || (campaign && (campaign.status !== "SENDING" || !await prisma.contact.findFirst({
    where: { audienceId: campaign.audienceId, email: { equals: to, mode: "insensitive" }, unsubscribed: false },
  })))) {
    outcome = { status: "suppressed", error: "Suppressed or cancelled before transmission." };
  } else if (job.attempts > maxAttempts) {
    outcome = { status: "failed", error: "Attempt limit reached." };
  } else {
    try {
      const domain = await authorizeSender({ workspaceId, from, to, subject }, [to], parseFromHeader(from).domain, !!campaign);
      outcome = await transmit(job, domain);
    } catch (err) {
      const temporary = err instanceof TypeError && err.message === "fetch failed";
      outcome = { status: temporary ? "queued" : "failed", error: err instanceof Error ? err.message : "Dispatch failed" };
    }
  }
  if (outcome.status === "queued" && job.attempts >= maxAttempts) outcome.status = "failed";
  const waiting = outcome.status === "queued";
  const delivered = outcome.status === "delivered";
  const hard = outcome.status === "failed" && detectHardBounce(outcome.error);
  const status = delivered ? "DELIVERED" : waiting ? "QUEUED" : hard ? "BOUNCED" : outcome.status === "suppressed" ? "CANCELLED" : "FAILED";
  const applied = await prisma.$transaction(async db => {
    if (campaignId) await db.$queryRaw`SELECT id FROM "BroadcastBlast" WHERE id = ${campaignId} FOR UPDATE`;
    const updated = await db.emailLog.updateMany({ where: { id: job.id, leaseId, status: "SENDING" }, data: {
      status, leaseId: null, bounceReason: outcome.error?.slice(0, 1000) || null,
      bounceType: hard ? "HARD" : waiting ? "SOFT" : null, latencyMs: Date.now() - +now,
      nextAttemptAt: waiting ? new Date(Date.now() + 60000 * 2 ** (job.attempts - 1)) : null,
      dkimSigned: outcome.signed || false,
      ...((delivered || status === "CANCELLED" || status === "BOUNCED") ? { deliveryData: Prisma.DbNull } : {}),
    } });
    if (campaignId && updated.count && !waiting) {
      const b = await db.broadcastBlast.update({ where: { id: campaignId },
        data: delivered ? { sentCount: { increment: 1 } } : { failedCount: { increment: 1 } } });
      if (b.status === "SENDING" && b.sentCount + b.failedCount >= b.totalRecipients) {
        await db.broadcastBlast.update({ where: { id: campaignId },
          data: { status: !b.failedCount ? "COMPLETED" : b.sentCount ? "PARTIAL" : "FAILED" } });
      }
    }
    return updated.count;
  });
  if (applied && (delivered || hard)) await dispatchWebhookEvents(workspaceId, delivered ? "email.delivered" : "email.bounced", {
    id: job.messageId, from, to, subject, created_at: new Date().toISOString(), bounce_reason: outcome.error,
  });
  return outcome.status === "suppressed" ? { status: "failed", error: outcome.error } : outcome;
}

async function transmit(job: EmailLog, domain: Awaited<ReturnType<typeof authorizeSender>>): Promise<Outcome> {
  const { from, to, subject, htmlBody, textBody, messageId } = job;
  const { replyTo, headers, attachments } = (job.deliveryData || {}) as Details;
  const { address, domain: sender } = parseFromHeader(from);
  const messageHeaders = {
    ...headers,
    "List-Unsubscribe": "<" + siteConfig.url + "/api/unsubscribe/" + job.unsubscribeToken + ">",
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    "Feedback-ID": "sendport:" + job.workspaceId + ":" + sender + ":blast",
    "X-Entity-Ref-ID": messageId,
  };
  const html = htmlBody || "", text = textBody || "";
  const dkim = domain?.dkimPrivateKey ? { domainName: domain.name, keySelector: domain.dkimSelector, privateKey: domain.dkimPrivateKey,
    headerFieldNames: "from:to:subject:date:message-id:mime-version:content-type:list-unsubscribe:list-unsubscribe-post" } : undefined;
  // Choose one transport per attempt. An ambiguous response must not trigger a second immediate send.
  if (process.env.MTA_SERVER_URL || process.env.MTA_SECRET_KEY) {
    const { mtaServerUrl, mtaSecretKey } = mtaConfig();
    const response = await fetch(mtaServerUrl + "/v1/deliver", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(60000),
      headers: { "Content-Type": "application/json", "X-MTA-Key": mtaSecretKey },
      body: JSON.stringify({ from_address: address, from_header: from, to_addresses: [to], subject, html, text,
        reply_to: replyTo, headers: messageHeaders, attachments, message_id: messageId,
        dkim_selector: dkim?.keySelector, dkim_domain: dkim?.domainName, dkim_private_key: dkim?.privateKey }),
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.status === "delivered" && data.recipient_count === 1) {
      return { status: "delivered", signed: Boolean(data.signed) };
    }
    const error = String(data.detail || "Mail server returned " + response.status);
    return { status: response.status === 429 || response.status === 503 || response.status === 408 ? "queued" : "failed", error };
  }

  const mail = { from, to: [to], subject, html, text, replyTo, headers: messageHeaders, dkim,
    attachments: attachments?.map(f => ({ ...f, content: Buffer.from(f.content, "base64") })) };
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT || 465);
    const secure = port === 465 || process.env.SMTP_SECURE === "true";
    const transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure, requireTLS: !secure,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 30000,
    });
    try {
      const info = await transport.sendMail({ ...mail, messageId: "<" + messageId + "@" + sender + ">" });
      if (!info.accepted.length) return { status: "failed", error: "Recipient refused" };
      return { status: "delivered", signed: !!dkim };
    } catch (err: any) {
      return { status: err.responseCode >= 400 && err.responseCode < 500 ? "queued" : "failed", error: err.message };
    }
  }
  if (process.env.ENABLE_RENDER_DIRECT_MX === "true") {
    const result = await dispatchDirectToMx({ ...mail, messageId });
    return result.success ? { status: "delivered", signed: !!dkim } : { status: result.temporary ? "queued" : "failed", error: result.error };
  }
  throw new Error("No mail transport is configured.");
}
