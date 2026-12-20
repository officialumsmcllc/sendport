"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send, Mail, Eye, MousePointer, AlertTriangle, RefreshCw, Check, Copy,
  Zap, X, ArrowRight, Globe, KeyRound, Code2, CheckCircle2 } from "lucide-react";
import type { DashboardInitialData } from "@/lib/data/dashboard-overview";
import ActivityChart from "./ActivityChart";

export default function DashboardClient({ initialData }: { initialData: DashboardInitialData }) {
  const [data, setData] = useState(initialData);
  const { user, stats, domains, apiKeysCount, recentEmails: recentEvents } = data;
  const [loading, setLoading] = useState(false);
  const [stale, setStale] = useState(false);
  const [updated, setUpdated] = useState("");
  const pending = useRef<AbortController | null>(null);
  const [wizardDismissed, setWizardDismissed] = useState(true);
  const wizardKey = "sendport:setup:" + user.id + ":" + data.workspaceId;
  const [codeLang, setCodeLang] = useState<"curl" | "node" | "python" | "php">("curl");
  const [copiedCode, setCopiedCode] = useState(false);
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testTo, setTestTo] = useState(user.email);
  const [testSubject, setTestSubject] = useState("Test email from Sendport");
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ success: boolean; message: string } | null>(null);
  const sender = domains.find(d => d.status === "VERIFIED");

  useEffect(() => {
    try { setWizardDismissed(localStorage.getItem(wizardKey) === "dismissed"); }
    catch { setWizardDismissed(false); }
  }, [wizardKey]);

  const refresh = useCallback(async (manual = false) => {
    if (pending.current && !manual) return;
    pending.current?.abort();
    const control = new AbortController();
    pending.current = control;
    if (manual) setLoading(true);
    try {
      const response = await fetch("/api/dashboard/overview", { signal: control.signal, cache: "no-store" });
      if (response.status === 401) {
        window.location.assign("/login?redirect=/dashboard");
        return;
      }
      if (!response.ok) throw new Error();
      const next: DashboardInitialData = await response.json();
      if (control.signal.aborted) return;
      setData(next);
      setUpdated(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      setStale(false);
    } catch {
      if (!control.signal.aborted) setStale(true);
    } finally {
      if (pending.current === control) {
        pending.current = null;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const sync = () => { if (!document.hidden) void refresh(); };
    if (initialData.unavailable) sync();
    const timer = setInterval(sync, 15000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      pending.current?.abort();
      pending.current = null;
    };
  }, [initialData.unavailable, refresh]);

  const openTest = () => {
    setTestFeedback(null);
    if (!testTo) setTestTo(user.email);
    setTestModalOpen(true);
  };

  const handleQuickSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testTo || !sender || sendingTest) return;
    setSendingTest(true);
    setTestFeedback(null);
    try {
      const res = await fetch("/api/v1/emails/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          from: "verify@" + sender.name,
          to: testTo,
          subject: testSubject,
          html: "<h2>Sendport test email</h2><p>This test was sent from your Sendport workspace. Check the email logs for delivery details.</p>",
        }),
      });
      const json = await res.json();
      const id = json.id || json.messageId;
      setTestFeedback({
        success: res.ok,
        message: res.ok ? "Test accepted. Track delivery in Email logs." + (id ? " ID " + id : "") :
          json.error || "Could not send the test. Check your domain settings.",
      });
      if (res.ok) void refresh(true);
    } catch {
      setTestFeedback({ success: false, message: "Could not confirm the send. Check the logs before retrying." });
    } finally { setSendingTest(false); }
  };


  // Sample code snippets for Quickstart
  const senderDomain = (domains || []).find((d) => d?.status === "VERIFIED")?.name || "yourdomain.com";

  const codeSnippets = {
    curl: `curl -X POST https://getsendport.com/api/v1/emails/send \\
  -H "Authorization: Bearer sk_live_your_api_key_here" \\
  -H "Content-Type: application/json" \\
  -d '{
    "from": "hello@${senderDomain}",
    "to": "${user?.email || "developer@example.com"}",
    "subject": "Hello from Sendport",
    "html": "<p>My first email via Sendport API!</p>"
  }'`,
    node: `// Using Node.js Native Fetch
const res = await fetch("https://getsendport.com/api/v1/emails/send", {
  method: "POST",
  headers: {
    "Authorization": "Bearer sk_live_your_api_key_here",
    "Content-Type": "application/json"
  },
  body: JSON.stringify({
    from: "hello@${senderDomain}",
    to: "${user?.email || "developer@example.com"}",
    subject: "Hello from Sendport",
    html: "<p>My first email via Sendport API!</p>"
  })
});
const data = await res.json();
console.log(data);`,
    python: `import requests

res = requests.post(
    "https://getsendport.com/api/v1/emails/send",
    headers={"Authorization": "Bearer sk_live_your_api_key_here"},
    json={
        "from": "hello@${senderDomain}",
        "to": "${user?.email || "developer@example.com"}",
        "subject": "Hello from Sendport",
        "html": "<p>My first email via Sendport API!</p>"
    }
)
print(res.json())`,
    php: `<?php
$ch = curl_init("https://getsendport.com/api/v1/emails/send");
curl_setopt($ch, CURLOPT_HTTPHEADER, [
  "Authorization: Bearer sk_live_your_api_key_here",
  "Content-Type: application/json"
]);
curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode([
  "from" => "hello@${senderDomain}",
  "to" => "${user?.email || "developer@example.com"}",
  "subject" => "Hello from Sendport",
  "html" => "<p>My first email via Sendport API!</p>"
]));
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
$response = curl_exec($ch);
curl_close($ch);
echo $response;`,
  };

  const copyCode = async (code: string) => {
    try { await navigator.clipboard.writeText(code); } catch { return; }
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const metrics = [
    { label: "Delivered", value: stats.delivered, rate: stats.deliveredRate, Icon: Mail, tone: "blue" },
    { label: "Opened", value: stats.opened, rate: stats.openRate, Icon: Eye, tone: "purple" },
    { label: "Clicked", value: stats.clicked, rate: stats.clickRate, Icon: MousePointer, tone: "green" },
    { label: "Bounced", value: stats.bounced, rate: stats.bounceRate, Icon: AlertTriangle, tone: "orange" },
  ];
  const onboarding = !wizardDismissed && !stats.sent && !recentEvents.length;
  const [domainFilter, setDomainFilter] = useState("");
  const events = recentEvents.filter(event => !domainFilter || event.domain === domainFilter);
  const [showMore, setShowMore] = useState(false);
  const count = (n: number) => n.toLocaleString("en");

  return (
    <div className="ws-overview">
      <div className="ws-heading">
        <div><h1>Overview</h1><p>Delivery and engagement across your verified domains.</p></div>
        <div className="flex gap-2 items-center flex-wrap">
          {updated && !stale && <span className="text-xs text-slate-500 mr-1">Updated {updated}</span>}
          <button className="ws-button" title="Refresh overview" aria-label="Refresh overview" onClick={() => refresh(true)} disabled={loading}>
            <RefreshCw size={16} className={loading ? "animate-spin" : ""}/>
          </button>
          <button className="ws-button" onClick={openTest}><Send size={15}/> Send test email</button>
        </div>
      </div>
      {(stale || data.unavailable) && <p className="ws-warning" role="alert">
        {data.unavailable ? "Workspace data is unavailable. Try refreshing." : "Refresh failed. Showing the last available numbers."}
      </p>}
      {!data.unavailable && <>
        {onboarding && <section className="ws-card ws-setup">
          <div className="ws-row"><h2>Set up your first email</h2>
            <button aria-label="Dismiss setup" onClick={() => {
              setWizardDismissed(true);
              try { localStorage.setItem(wizardKey, "dismissed"); } catch {}
            }}><X size={17}/></button>
          </div>
          <div className="ws-steps">
            <Link href="/dashboard/domains">{sender ? <CheckCircle2 size={17}/> : <Globe size={17}/>}{sender ? "Domain verified" : "Verify a domain"}</Link>
            <Link href="/dashboard/api-keys">{apiKeysCount ? <CheckCircle2 size={17}/> : <KeyRound size={17}/>}{apiKeysCount ? "API key created" : "Create an API key"}</Link>
            <button onClick={openTest}><Send size={16}/> Send a test</button>
          </div>
        </section>}
        <div className="ws-stats">
          {metrics.map(({label, value, rate, Icon, tone}) => <section className="ws-card" key={label}>
            <div className="ws-stat-label"><span data-tone={tone}><Icon size={17}/></span>{label}</div>
            <div className="ws-row mt-3"><strong>{count(value)}</strong><span title="Share of all logged messages">{stats.sent ? rate : "—"}</span></div>
          </section>)}
        </div>
        <div className="ws-columns">
          <ActivityChart activity={data.activity}/>
          <section className="ws-card ws-access">
            <div className="ws-row"><h2>Daily sending limit</h2><Link href="/dashboard/billing">Billing <ArrowRight size={14}/></Link></div>
            <div className="mt-4"><strong>{count(stats.quotaToday)}</strong> / {count(stats.quotaTotal)} emails</div>
            <progress aria-label="Daily sending quota" max={Math.max(1,stats.quotaTotal)} value={Math.min(stats.quotaToday,stats.quotaTotal)}/>
            <p className="text-xs text-slate-500">{count(Math.max(0, stats.quotaTotal - stats.quotaToday))} remaining · Resets at midnight UTC</p>
            <div className="ws-shortcuts">
              <Link href="/dashboard/domains"><Globe size={16}/> Domains<span>{domains.filter(d => d.status === "VERIFIED").length} verified</span><ArrowRight size={14}/></Link>
              <Link href="/dashboard/api-keys"><KeyRound size={16}/> API keys<span>{apiKeysCount}</span><ArrowRight size={14}/></Link>
              <Link href="/dashboard/playground"><Code2 size={16}/> API playground<ArrowRight size={14}/></Link>
            </div>
          </section>
        </div>
        <section className="ws-card">
          <div className="ws-row ws-title"><h2>Recent emails</h2>
            <div className="flex gap-3 flex-wrap items-center">
              {domains.length > 0 && <select aria-label="Filter recent emails by domain" value={domainFilter} onChange={e => setDomainFilter(e.target.value)}>
                <option value="">All domains</option>
                {domains.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
              </select>}
              <Link href="/dashboard/logs">View logs <ArrowRight size={14}/></Link>
            </div>
          </div>
          {!events.length ? <div className="ws-empty"><Mail size={24}/>{domainFilter ? "No recent messages for this domain." : "No email activity yet."}
            <button className="ws-button" onClick={openTest}>Send test email</button>
          </div> : <>
            <div className="overflow-x-auto">
              <table className="ws-table"><thead><tr><th>Recipient</th><th>Subject</th><th>Status</th><th>Domain</th><th>DKIM</th><th>Time</th></tr></thead>
                <tbody>{events.slice(0, showMore ? events.length : 6).map(evt => <tr key={evt.id}>
                  <td title={evt.to}>{evt.to}</td><td title={evt.subject}>{evt.subject}</td>
                  <td><span className="ws-status" data-status={evt.status}>{evt.status.toLowerCase()}</span></td>
                  <td>{evt.domain}</td><td>{evt.dkim ? "Signed" : "Unsigned"}</td><td>{evt.date} · {evt.time}</td>
                </tr>)}</tbody>
              </table>
            </div>
            {events.length > 6 && <button className="ws-expand" onClick={() => setShowMore(!showMore)}>{showMore ? "Show less" : "Show all " + events.length + " recent messages"}</button>}
          </>}
        </section>
      </>}
      <details className="ws-card ws-code">
        <summary>API code examples</summary>

          <div className="mt-5 pt-4 border-t border-slate-200/80">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-primary-600" /> Example
              </span>
              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-xs font-semibold">
                {(["curl", "node", "python", "php"] as const).map((lang) => (
                  <button
                    key={lang}
                    onClick={() => setCodeLang(lang)}
                    className={`px-2.5 py-1 rounded-md transition-all uppercase text-[10px] font-bold cursor-pointer ${
                      codeLang === lang
                        ? "bg-white text-slate-900 shadow-xs"
                        : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative rounded-2xl bg-slate-950 p-4 font-mono text-xs text-slate-300 overflow-x-auto shadow-inner">
              <button
                onClick={() => copyCode(codeSnippets[codeLang])}
                className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition-colors cursor-pointer"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCode ? "Copied" : "Copy"}</span>
              </button>
              <pre className="pr-16 text-[11px] leading-relaxed whitespace-pre overflow-x-auto">
                {codeSnippets[codeLang]}
              </pre>
            </div>
          </div>

      </details>
      {testModalOpen && (
        <dialog aria-label="Send test email" className="ws-dialog" ref={el => { if (el && !el.open) el.showModal(); }} onClose={() => setTestModalOpen(false)}>
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 sm:p-7 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-primary-50 text-primary-600">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">Send test email</h3>
                  <p className="text-xs text-slate-500">Send a message from your verified domain.</p>
                </div>
              </div>
              <button
                aria-label="Close test email" onClick={() => setTestModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {testFeedback && (
              <div
                className={`p-3.5 rounded-xl text-xs font-medium ${
                  testFeedback.success
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-rose-50 text-rose-800 border border-rose-200"
                }`}
              >
                {testFeedback.message}
              </div>
            )}

            <form onSubmit={handleQuickSend} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Recipient email
                </label>
                <input
                  type="email" aria-label="Recipient email"
                  required
                  value={testTo}
                  onChange={(e) => setTestTo(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Subject</label>
                <input
                  type="text" aria-label="Subject"
                  required
                  value={testSubject}
                  onChange={(e) => setTestSubject(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-primary-500 focus:ring-1 focus:ring-primary-500 transition-colors"
                />
              </div>

              {!sender && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="text-[11px]">No verified domain found. Add and verify your domain to dispatch emails.</span>
                  </div>
                  <Link
                    href="/dashboard/domains"
                    className="font-bold underline text-amber-800 hover:text-amber-950 shrink-0 text-[11px]"
                  >
                    Verify Domain &rarr;
                  </Link>
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-[11px] leading-relaxed">
                <strong>Sender</strong>{" "}
                <span className="font-mono text-slate-800 font-bold">
                  {sender ? "verify@" + sender.name : "Pending domain verification"}
                </span>{" "}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setTestModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sendingTest || !sender}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-xs font-extrabold shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  title={!sender ? "Verify a domain first" : ""}
                >
                  {sendingTest ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{sendingTest ? "Sending..." : "Send test"}</span>
                </button>
              </div>
            </form>
          </div>
        </dialog>
      )}
    </div>
  );
}
