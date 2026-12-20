"use client";

import { useState } from "react";
import { Activity } from "lucide-react";

export default function MailHealth() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ message: string; ok: boolean; at: string }>();
  async function check() {
    setBusy(true);
    let message = "Could not verify the mail service.";
    let ok = false;
    try {
      const res = await fetch("/api/admin/mta/status", { cache: "no-store" });
      const status = await res.json();
      ok = res.ok && status.online === true;
      message = ok ? `${status.hostname} responded in ${status.latencyMs} ms` : status.message || message;
    } catch {
      message = "Connection failed. Try again.";
    } finally {
      setResult({ message, ok, at: new Date().toLocaleTimeString() });
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex-1 min-w-[9rem]">
        <h3 className="font-medium">Mail service</h3>
        <p role="status" className={"text-xs mt-1 break-words " + (busy || !result ? "text-slate-400" : result.ok ? "text-emerald-400" : "text-amber-300")}>
          {busy ? "Checking service..." : result ? result.message + " · " + result.at : "Health check on demand"}
        </p>
      </div>
      <button className="sp-admin-btn" onClick={check} disabled={busy}>
        <Activity size={15} className={busy ? "animate-pulse" : ""}/> {busy ? "Checking" : "Test"}
      </button>
    </div>
  );
}
