
"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Globe,
  Plus,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  RefreshCw,
  Copy,
  Check,
  ShieldCheck,
  Activity,
  Trash2,
  Zap,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import type { DnsDiagnosticReport } from "@/types/dns";

interface DomainItem {
  id: string;
  name: string;
  status: "VERIFIED" | "PENDING" | "FAILED";
  dkimSelector: string;
  dkimPublicKey?: string;
  spfRecord?: string;
  dmarcRecord?: string;
  bimiSelector?: string;
  bimiRecord?: string;
  bimiSvgContent?: string;
  isBimiValid?: boolean;
  bimiStatus?: string;
  spfValid: boolean;
  dkimValid: boolean;
  dmarcValid: boolean;
  verifiedAt: string;
}

export default function DomainsPage() {
  const [domains, setDomains] = useState<DomainItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDomain, setSelectedDomain] = useState<DomainItem | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [planInfo, setPlanInfo] = useState<{ plan: string; limit: number; count: number; canAddMore: boolean }>({
    plan: "STARTER",
    limit: 1,
    count: 0,
    canAddMore: true,
  });
  const [newDomainName, setNewDomainName] = useState("");
  const [addingDomain, setAddingDomain] = useState(false);
  const [scanAllVerifying, setScanAllVerifying] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [diagnosticReport, setDiagnosticReport] = useState<DnsDiagnosticReport | null>(null);
  const [inspectingReport, setInspectingReport] = useState(false);
  const [bimiUploading, setBimiUploading] = useState(false);
  const [bimiNotice, setBimiNotice] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const handleBimiUpload = async (domainName: string, file: File) => {
    try {
      setBimiUploading(true);
      setBimiNotice(null);

      const text = await file.text();
      const cleanDomain = domainName.replace(/\/+$/, "").toLowerCase();

      const res = await fetch(`/api/v1/domains/bimi/${cleanDomain}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ svg: text }),
      });

      const data = await res.json();
      if (res.ok) {
        setBimiNotice({
          type: "success",
          message: "BIMI logo sanitized & saved! Add the DNS TXT record below to activate in Gmail & Yahoo.",
        });
        setSelectedDomain((prev) =>
          prev
            ? {
                ...prev,
                bimiRecord: data.bimiRecord,
                bimiStatus: "READY_FOR_DNS",
                bimiSvgContent: text,
              }
            : null
        );
        fetchDomains();
      } else {
        setBimiNotice({
          type: "error",
          message: data.error || "Failed to process SVG logo.",
        });
      }
    } catch (err: any) {
      setBimiNotice({
        type: "error",
        message: err.message || "Failed to upload logo file.",
      });
    } finally {
      setBimiUploading(false);
    }
  };

  const fetchDomains = async () => {
    try {
      if (!domains.length) setLoading(true);
      const res = await fetch("/api/v1/domains");
      if (res.ok) {
        const data = await res.json();
        if (data.plan) {
          setPlanInfo({
            plan: data.plan,
            limit: data.limit || 1,
            count: data.count || data.domains?.length || 0,
            canAddMore: Boolean(data.canAddMore),
          });
        }
        if (data.domains) {
          const mapped: DomainItem[] = data.domains.map((d: any) => ({
            id: d.id,
            name: d.name,
            status: d.status || "PENDING",
            dkimSelector: d.dkimSelector || "sendport",
            dkimPublicKey: d.dkimPublicKey || "",
            spfRecord: d.spfRecord || "v=spf1 include:mail.getsendport.com ~all",
            dmarcRecord: d.dmarcRecord || "v=DMARC1; p=none; rua=mailto:dmarc@getsendport.com",
            spfValid: d.isSpfValid || false,
            dkimValid: d.isDkimValid || false,
            dmarcValid: d.isDmarcValid || false,
            isBimiValid: d.isBimiValid, bimiRecord: d.bimiRecord,
            verifiedAt: d.status === "VERIFIED" && d.verifiedAt ? new Date(d.verifiedAt).toLocaleDateString() : "—",
          }));
          setDomains(mapped);

          setSelectedDomain(prev => prev ? mapped.find(m => m.id === prev.id) ?? prev : null);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDomains();
  }, []);

  const [copyError, setCopyError] = useState(false);
  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopyError(false);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch { setCopyError(true); }
  };

  const latest = React.useRef(0);
  const check = async (id: string) => {
    const res = await fetch("/api/v1/domains/inspect?domainId=" + encodeURIComponent(id), { cache: "no-store" });
    if (!res.ok) throw Error("DNS check failed");
    const {report} = await res.json();
    if (!report) throw Error("No report");
    return report as DnsDiagnosticReport;
  };
  const handleSelectDomain = async (dom: DomainItem) => {
    const request = ++latest.current;
    setBannerNotice(null);
    setBimiNotice(null);
    setCopyError(false);
    setSelectedDomain(dom);
    setDiagnosticReport(null);
    setInspectingReport(true);
    try {
      const report = await check(dom.id);
      if (latest.current !== request) return;
      setDiagnosticReport(report);
      await fetchDomains();
    } catch {
      if (latest.current === request) setBannerNotice({type:"error",message:"DNS lookup failed. Check again before editing records."});
    } finally {
      if (latest.current === request) setInspectingReport(false);
    }
  };
  const handleScanAll = async () => {
    setScanAllVerifying(true);
    try {
      const results = await Promise.allSettled(domains.map(d => check(d.id)));
      await fetchDomains();
      const errors = results.filter(r => r.status === "rejected").length;
      setBannerNotice(errors ? {type:"error", message:"Some DNS checks failed. Open DNS setup to retry."} :
        {type:"success", message:"DNS checks complete. Open DNS setup for any pending domain."});
    } finally { setScanAllVerifying(false); }
  };

  const handleDeleteDomain = async (dom: DomainItem) => {
    if (!confirm(`Are you sure you want to remove domain "${dom.name}" from your workspace?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/v1/domains?id=${dom.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDomains((prev) => prev.filter((d) => d.id !== dom.id));
        if (selectedDomain?.id === dom.id) {
          setSelectedDomain(null);
        }
        setBannerNotice({
          type: "success",
          message: `Domain '${dom.name}' was removed.`,
        });
      } else {
        const data = await res.json();
        alert(data.error || "Failed to delete domain.");
      }
    } catch {
      alert("Network error removing domain.");
    }
  };

  const handleAddDomain = async () => {
    if (!newDomainName.trim() || addingDomain) return;
    const clean = newDomainName.toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "").trim();
    try {
      setAddingDomain(true);
      const res = await fetch("/api/v1/domains", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: clean }),
      });
      if (res.ok) {
        const data = await res.json();
        const dkimRec = data.records?.find((r: any) => r.type === "TXT" && r.name?.includes("_domainkey"));
        const spfRec = data.records?.find((r: any) => r.type === "TXT" && r.priority?.includes("SPF"));
        const dmarcRec = data.records?.find((r: any) => r.type === "TXT" && r.name?.includes("_dmarc"));
        const newDom: DomainItem = {
          id: data.id || `dom_${Date.now()}`,
          name: clean,
          status: "PENDING",
          dkimSelector: "sendport",
          dkimPublicKey: dkimRec?.value || "",
          spfRecord: spfRec?.value || "v=spf1 include:mail.getsendport.com ~all",
          dmarcRecord: dmarcRec?.value || "v=DMARC1; p=none; rua=mailto:dmarc@getsendport.com",
          spfValid: false,
          dkimValid: false,
          dmarcValid: false,
          verifiedAt: "Pending DNS verification",
        };
        setDomains((prev) => [newDom, ...prev]);
        handleSelectDomain(newDom);
        setShowAddModal(false);
        setNewDomainName("");
        fetchDomains();
      } else {
        const err = await res.json();
        if (res.status === 403 || err.code === "DOMAIN_LIMIT_REACHED") {
          setShowAddModal(false);
          setShowUpgradeModal(true);
        } else {
          alert(err.error || "Failed to add domain.");
        }
      }
    } catch {
      alert("Network error adding domain.");
    } finally {
      setAddingDomain(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* BANNER NOTICE */}
      {bannerNotice && (
        <div
          className={`p-4 rounded-2xl border text-xs font-semibold flex items-center justify-between ${
            bannerNotice.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-amber-50 border-amber-200 text-amber-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {bannerNotice.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            )}
            <span>{bannerNotice.message}</span>
          </div>
          <button
            onClick={() => setBannerNotice(null)}
            className="text-slate-400 hover:text-slate-600 text-xs ml-3"
          >
            ✕
          </button>
        </div>
      )}

      {/* HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1>Domains</h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              {domains.length} / {planInfo.limit >= 999 ? "∞" : planInfo.limit} Domains Connected
              {planInfo.plan === "STARTER" && <span className="text-slate-400 font-normal ml-0.5">(Free Plan)</span>}
            </span>
            {domains.length >= planInfo.limit && planInfo.plan === "STARTER" && (
              <Link
                href="/dashboard/billing"
                className="inline-flex items-center gap-1 rounded-full bg-primary-50 text-primary-700 border border-primary-200 px-2.5 py-0.5 text-[11px] font-bold hover:bg-primary-100 transition-all shadow-xs"
              >
                <Zap className="w-3 h-3 text-primary-600" /> Upgrade for more
              </Link>
            )}
          </div>
          <p className="text-sm text-slate-500 mt-1">Verify your sending domains and manage DKIM, SPF and DMARC records.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={handleScanAll}
            disabled={scanAllVerifying}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-primary-600 ${scanAllVerifying ? "animate-spin" : ""}`} />
            Scan DNS Records
          </button>
          <button
            onClick={() => {
              if (domains.length >= planInfo.limit && planInfo.plan === "STARTER") {
                setShowUpgradeModal(true);
              } else {
                setShowAddModal(true);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" /> Add Domain
          </button>
        </div>
      </div>

      {/* DOMAINS LIST TABLE */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-card overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-16 bg-slate-50 border border-slate-100 rounded-xl p-4 flex items-center justify-between animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="w-5 h-5 bg-slate-200 rounded-full" />
                  <div className="h-4 w-36 bg-slate-200 rounded" />
                </div>
                <div className="h-5 w-24 bg-slate-100 rounded-full" />
                <div className="h-4 w-28 bg-slate-100 rounded" />
                <div className="h-7 w-20 bg-slate-200 rounded-lg" />
              </div>
            ))}
          </div>
        ) : domains.length === 0 ? (
          <div className="p-12 text-center text-slate-500 space-y-3">
            <Globe className="w-10 h-10 mx-auto text-slate-300" />
            <h3 className="text-sm font-bold text-slate-800">No Sending Domains Added Yet</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Add your domain to generate 2048-bit DKIM keys, SPF authentication, and DMARC records.
            </p>
            <button
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 transition-all"
            >
              <Plus className="w-3.5 h-3.5" /> Add Your First Domain
            </button>
          </div>
        ) : (<>
          <div className="divide-y divide-slate-200 lg:hidden">
            {domains.map(d => <div key={d.id} className="p-4 space-y-3">
              <strong className="block break-all">{d.name}</strong>
              <p className="text-sm text-slate-600">{d.status==="VERIFIED"?"Verified":"Setup incomplete"} · SPF {d.spfValid?"✓":"pending"} · DKIM {d.dkimValid?"✓":"pending"}</p>
              <div className="flex justify-between">
                <button onClick={()=>handleSelectDomain(d)} className="bg-blue-600 text-white px-4 py-2 rounded-lg">{d.status==="VERIFIED"?"View DNS":"Set up DNS"}</button>
                <button aria-label={"Remove "+d.name} className="px-3" onClick={()=>handleDeleteDomain(d)}><Trash2 size={16}/></button>
              </div>
            </div>)}
          </div>
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-100 text-slate-500 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Domain</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">DKIM</th>
                  <th className="px-5 py-3">SPF</th>
                  <th className="px-5 py-3">BIMI Logo</th>
                  <th className="px-5 py-3">Verified on</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {domains.map((dom) => (
                  <tr key={dom.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-4 font-mono font-bold text-slate-900 flex items-center gap-2">
                      <Globe className="w-4 h-4 text-slate-400" />
                      <span>{dom.name}</span>
                    </td>
                    <td className="px-5 py-4">
                      {dom.status === "VERIFIED" ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 border border-emerald-100">
                          <CheckCircle2 className="w-3 h-3" /> Verified
                        </span>
                      ) : dom.status === "FAILED" ? (
                        <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200">
                          <AlertCircle className="w-3 h-3" /> Conflict Detected
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-100">
                          <AlertTriangle className="w-3 h-3" /> Pending DNS
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {dom.dkimValid ? (
                        <span className="text-emerald-600 font-semibold flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5" /> Verified
                        </span>
                      ) : (
                        <span className="text-slate-400">Needs setup</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {dom.spfValid ? (
                        <span className="text-slate-700 font-mono text-[11px]">Verified</span>
                      ) : (
                        <span className="text-slate-400 font-mono text-[11px]">Needs setup</span>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      {dom.isBimiValid || dom.bimiSvgContent ? (
                        <span className="inline-flex items-center gap-1 rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200">
                          <CheckCircle2 className="w-3 h-3 text-blue-600" /> Active
                        </span>
                      ) : (
                        <span className="text-slate-400 text-[11px]">Optional</span>
                      )}
                    </td>
                    <td className="px-5 py-4 text-slate-500">{dom.verifiedAt}</td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleSelectDomain(dom)}
                          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                          title="View DNS setup and live diagnostic health"
                        >
                          <Activity className="w-3.5 h-3.5" />
                          {"VERIFIED" === dom.status ? "View DNS" : "Set up DNS"}
                        </button>
                        <button
                          onClick={() => handleDeleteDomain(dom)}
                          className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors"
                          title="Delete domain"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {selectedDomain && (() => {
        const d = selectedDomain, r = diagnosticReport;
        const root = d.name.replace(/\/+$/, "");
        const cloud = r?.dnsProvider.name.toLowerCase().includes("cloudflare");
        const ready = r && r.spf.status === "PASS" && r.dkim.status === "PASS" && !r.hasFatalConflict;
        const host = (prefix:string) => cloud ? prefix : prefix === "@" ? root : prefix + "." + root;
        const field = (label:string, value:string, key:string) => (
          <div className="min-w-0">
            <div className="flex justify-between items-center mb-1 text-xs font-semibold text-slate-600">{label}
              <button type="button" onClick={() => handleCopy(value,key)} className="inline-flex items-center gap-1 p-1 text-blue-700">
                {copiedKey===key ? <Check size={14}/> : <Copy size={14}/>}{copiedKey===key ? "Copied" : "Copy " + label.toLowerCase()}
              </button>
            </div>
            <code className="block rounded-lg border bg-slate-50 p-3 break-all text-xs select-all text-slate-900">{value}</code>
          </div>
        );
        const record = (name:string, ok:boolean, hint:string, prefix:string, value:string) => (
          <details key={name+ok} open={!ok} className="rounded-xl border border-slate-200 bg-white px-4">
            <summary className="cursor-pointer py-4 text-sm font-semibold text-slate-900">
              <span className={ok?"float-right text-emerald-700":"float-right text-amber-800"}>{ok?"✓ Verified":"Needs attention"}</span>{name}
            </summary>
            <p className="text-sm leading-6 text-slate-600 mb-3">{ok?"This record is already set up. Leave it unchanged.":hint}</p>
            {!ok && value && <div className="space-y-2 pb-4">{field("Name",host(prefix),name+"host")}{field("Value",value,name+"val")}</div>}
          </details>
        );
        const key = d.dkimPublicKey || "";
        const spfExists = !!r?.spf.recordsFound.length;
        return <dialog ref={el=>{if(el&&!el.open) el.showModal()}} onCancel={()=>setSelectedDomain(null)}
          aria-labelledby="setup-title" className="m-auto w-[calc(100%-24px)] max-w-xl rounded-2xl bg-white shadow-xl backdrop:bg-slate-950/50">
          <div className="flex max-h-[88dvh] flex-col">
            <header className="border-b p-5">
              <button className="float-right text-sm text-slate-600 p-1" onClick={()=>setSelectedDomain(null)}>Close</button>
              <h2 id="setup-title" className="text-xl font-bold text-slate-900">Set up sending</h2>
              <p className="break-all text-sm text-slate-600">{root}</p>
            </header>
            <div className="overflow-y-auto p-5 space-y-3 text-sm text-slate-700" aria-live="polite">
              {inspectingReport ? <p>Checking your DNS records…</p> : !r ? <p>DNS lookup failed. Try again before making changes.</p> : <>
                <div className="rounded-xl bg-blue-50 p-4 leading-6 text-blue-950">
                  <strong>{ready ? "Ready to send" : "Finish your DNS setup"}</strong>
                  <p>{ready ? "Your sending records are verified." : "Open your DNS settings. Use TXT records and leave TTL on Auto. Only change the records shown below."}</p>
                  {!ready && cloud && <a className="text-blue-700 underline font-semibold" target="_blank" rel="noopener noreferrer" href={"https://dash.cloudflare.com/?to=/:account/"+encodeURIComponent(root)+"/dns/records"}>Open Cloudflare DNS ↗</a>}
                </div>
                {record("SPF · Allow sending",r.spf.status==="PASS",r.spf.multipleDetected ?
                  "You have several SPF records. Ask your DNS provider to combine them into one, preserving all existing senders. Then check again." :
                  spfExists ? "Edit the existing TXT record starting with v=spf1. Replace its value with the one below. It keeps your other senders. Do not add a second SPF record." :
                  "Look for a TXT value starting with v=spf1. If one exists, check again before editing. Otherwise add this TXT record.","@",r.spf.suggestedMergedRecord)}
                {record("DKIM · Sign emails",r.dkim.status==="PASS",!key?"Key unavailable. Refresh before editing.":r.dkim.status==="MISMATCH"?"Replace the old key at this name with the complete value below. Keep only one key for this selector.":"Add this TXT record. Copy the entire value, including the long key.",d.dkimSelector+"._domainkey",key && (key.startsWith("v=")?key:"v=DKIM1; k=rsa; p="+key))}
                {r.dmarc.multipleDetected && <p className="text-amber-800">Several DMARC policies were found. Ask your DNS provider to keep one policy before verifying.</p>}
                <details open={r.dmarc.multipleDetected} className="border-t pt-3">
                  <summary className="cursor-pointer font-medium">Domain protection, incoming mail and logo</summary>
                  <div className="mt-3 space-y-3 text-sm">
                    {!r.dmarc.multipleDetected && (r.dmarc.status==="PASS"?<p>DMARC verified</p>:<><p>Recommended DMARC policy for domains without an existing policy</p>{field("Name",host("_dmarc"),"dmh")}{field("Value","v=DMARC1; p=none","dmv")}</>)}
                    <p>Optional incoming mail (MX). Only change this if moving incoming mail to Sendport. Keep your current provider’s MX records for normal sending.</p>
                    {field("Name",host("@"),"mxh")}{field("Priority","10","mxp")}{field("Server","inbound.getsendport.com","mx")}
                    <p>Optional brand logo (BIMI). Requires an enforced DMARC policy. Mailbox providers decide whether to display your logo.</p>
                    <input aria-label="Upload SVG logo" type="file" accept=".svg,image/svg+xml" disabled={bimiUploading} onChange={e=>{const f=e.target.files?.[0];if(f)handleBimiUpload(root,f)}}/>
                    {bimiNotice && <p>{bimiNotice.message}</p>}
                    {field("Name",host("default._bimi"),"bh")}{field("Value",d.bimiRecord || "v=BIMI1; l=https://getsendport.com/api/v1/domains/bimi/"+root+"/logo.svg;","bv")}
                  </div>
                </details>
                {copyError && <p role="alert">Select the value and copy it manually.</p>}
              </>}
            </div>
            <footer className="border-t p-4 flex items-center gap-3 justify-between">
              <span className="text-xs text-slate-600">{ready?"Send a test when you’re ready.":"DNS changes may take time to appear."}</span>
              {ready ? <Link href="/dashboard/playground" className="rounded-lg bg-blue-600 px-4 py-3 text-white text-sm whitespace-nowrap">Send a test</Link> :
              <button disabled={inspectingReport} onClick={()=>handleSelectDomain(d)} className="rounded-lg bg-blue-600 px-4 py-3 text-white text-sm whitespace-nowrap disabled:opacity-60">{inspectingReport?"Checking…":"Check DNS"}</button>}
            </footer>
          </div>
        </dialog>
      })()}

      {/* ADD DOMAIN MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 border border-slate-200">
            <h3 className="text-lg font-bold text-slate-900">Add Sending Domain</h3>
            <p className="text-xs text-slate-500">
              Enter your domain name to generate unique 2048-bit RSA DKIM keys, SPF, and DMARC authentication records.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">Domain Name</label>
              <input
                type="text"
                autoFocus
                placeholder="e.g. acme.corp or mail.startup.io"
                value={newDomainName}
                onChange={(e) => setNewDomainName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddDomain();
                  }
                }}
                style={{ color: "#0f172a", backgroundColor: "#ffffff" }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 font-bold focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 focus:outline-none shadow-sm"
              />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 space-y-1">
              <span className="font-bold text-slate-800 flex items-center gap-1">
                <Info className="w-3.5 h-3.5 text-primary-600" /> DNS Setup Note:
              </span>
              <p>
                After adding your domain, you will receive DKIM, SPF, and DMARC TXT records. If your domain already uses Google Workspace, Zoho, or Outlook, you will merge SendPort into your existing SPF record without creating duplicates.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={addingDomain || !newDomainName.trim()}
                onClick={handleAddDomain}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors shadow-sm"
              >
                {addingDomain ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Generating...
                  </>
                ) : (
                  "Generate Records"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UPGRADE PLAN MODAL */}
      {showUpgradeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4 border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-50 text-primary-700 text-xs font-bold border border-primary-100">
                <Sparkles className="w-3.5 h-3.5 text-primary-600" /> Growth Plan Required
              </div>
              <button
                onClick={() => setShowUpgradeModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-semibold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-lg font-black text-slate-900">
                Domain Limit Reached ({domains.length} / {planInfo.limit >= 999 ? "∞" : planInfo.limit})
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                The free <strong>Starter Plan</strong> allows 1 verified custom domain. To connect multiple domains, send up to 3,000 emails/day, and access 30-day logs, upgrade to the <strong>Growth Plan</strong>.
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2 text-xs text-slate-700">
              <div className="flex items-center justify-between font-bold text-slate-900">
                <span>Growth Plan Features</span>
                <span className="text-primary-600 font-extrabold">$20 / month</span>
              </div>
              <ul className="space-y-1.5 text-[11px] text-slate-600">
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Up to 5 Custom Verified Domains
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> 3,000 Emails / Day (90,000 / month)
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Automated 30-Day Domain Warmup
                </li>
                <li className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Audience Contact Manager & 30-Day Logs
                </li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowUpgradeModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Maybe Later
              </button>
              <Link
                href="/dashboard/billing"
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 transition-all"
              >
                Upgrade to Growth <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
