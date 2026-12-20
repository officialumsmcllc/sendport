"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Megaphone, Plus, RefreshCw } from "lucide-react";

type Campaign = {
  id: string; subject: string; fromEmail: string; status: string; createdAt: string;
  totalRecipients: number; sentCount: number; failedCount: number;
};

export default function CampaignsPage() {
  const [history, setHistory] = useState<Campaign[]>([]);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  async function refresh() {
    setBusy(true);
    try {
      const response = await fetch("/api/v1/broadcasts/send", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const json = await response.json();
      if (!Array.isArray(json.history)) throw new Error();
      setHistory(json.history);
      setFailed(false);
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }

  useEffect(() => { void refresh(); }, []);
  const results = history.filter(c => (c.subject + " " + c.fromEmail).toLowerCase().includes(query.trim().toLowerCase()));

  return <div className="space-y-6">
    <div className="ws-heading">
      <div><h1>Campaigns</h1><p>Track your 20 most recent campaigns.</p></div>
      <Link href="/dashboard/campaigns/new" className="ws-button ws-primary"><Plus size={16}/> Create campaign</Link>
    </div>
    <section className="ws-card">
      <div className="ws-row ws-title">
        <input className="ws-search" type="search" aria-label="Search campaigns" placeholder="Search by subject or sender" value={query} onChange={e => setQuery(e.target.value)}/>
        <button className="ws-button" disabled={busy} onClick={refresh}><RefreshCw size={15} className={busy ? "animate-spin" : ""}/>Refresh</button>
      </div>
      {failed && <p role="alert" className="ws-warning">Couldn’t refresh campaign history. Please try again.</p>}
      {!results.length ? <div className="ws-empty" role="status">
        {busy ? "Loading campaigns…" : failed ? "History unavailable" : query ? "No campaigns match your search." : <>
          <Megaphone size={24}/><h2>No campaigns yet</h2><p>Choose an audience to start your first campaign.</p>
          <Link href="/dashboard/campaigns/new" className="ws-button">Choose audience</Link>
        </>}
      </div> : <div className="overflow-x-auto">
        <table className="ws-table"><thead><tr><th>Campaign</th><th>Status</th><th>Recipients</th><th>Sent</th><th>Failed</th><th>Created</th></tr></thead>
          <tbody>{results.map(c => <tr key={c.id}>
            <td title={c.subject}><strong>{c.subject}</strong><div className="text-xs text-slate-500">{c.fromEmail}</div></td>
            <td><span className="ws-status" data-status={c.status}>{c.status.toLowerCase()}</span></td>
            <td>{c.totalRecipients.toLocaleString()}</td><td>{c.sentCount.toLocaleString()}</td><td>{c.failedCount.toLocaleString()}</td>
            <td>{new Date(c.createdAt).toLocaleString()}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  </div>;
}
