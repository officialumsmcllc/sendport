"use client";

import MailHealth from "../MailHealth";
import React, { useState, useEffect } from "react";
import {
  Cpu,
  RefreshCw,
  Sliders,
  CheckCircle2,
} from "lucide-react";

export default function AdminSystemPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rateLimit, setRateLimit] = useState(250);
  const [maintenance, setMaintenance] = useState(false);
  const [dkimEnforce, setDkimEnforce] = useState(true);
  const [inbound, setInbound] = useState(true);
  const [saveMsg, setSaveMsg] = useState("");
  const fetchSystemData = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/admin/system");
      if (res.ok) {
        const json = await res.json();
        setData(json);
        if (json.config) {
          setRateLimit(json.config.globalRateLimitPerSec || 250);
          setMaintenance(json.config.maintenanceMode || false);
          setDkimEnforce(json.config.strictDkimEnforcement ?? true);
          setInbound(json.config.inboundProcessing ?? true);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSystemData();
  }, []);

  const handleSaveConfig = async () => {
    try {
      setSaving(true);
      setSaveMsg("");
      const res = await fetch("/api/admin/system", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          globalRateLimitPerSec: Number(rateLimit),
          maintenanceMode: maintenance,
          strictDkimEnforcement: dkimEnforce,
          inboundProcessing: inbound,
        }),
      });
      if (res.ok) {
        setSaveMsg("Cluster configuration synced to live nodes successfully!");
        setTimeout(() => setSaveMsg(""), 3500);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1>Infrastructure</h1>
          <p>Check the mail service and manage sending limits.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchSystemData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 sp-admin-surface px-3.5 py-2 text-xs font-bold text-white hover:bg-white/5 shadow-sm transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-blue-400 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {saveMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/80 p-3 text-xs font-bold text-emerald-300 flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          {saveMsg}
        </div>
      )}

      <section className="sp-admin-card">
        <div className="p-5"><MailHealth /></div>
        {data?.relays?.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead><tr><th>Relay</th><th>Status</th><th>Latency</th><th>Reputation</th><th>Queue</th><th>IPs</th></tr></thead>
              <tbody>{data.relays.map((relay: any) => (
                <tr key={relay.host}>
                  <td>{relay.name}<div className="text-slate-400">{relay.host}</div></td>
                  <td>{relay.status}</td><td>{relay.latencyMs == null ? "—" : relay.latencyMs + " ms"}</td>
                  <td>{relay.reputation}</td><td>{relay.queueSize}</td><td>{relay.activeIps?.join(", ")}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      {/* Global Cluster Controls & Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Throttle & Security Controls */}
        <div className="rounded-2xl border border-white/5 sp-admin-surface p-5 shadow-xl space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-amber-400" />
            Global Throughput & Sending Throttle
          </h3>

          <div className="space-y-4 pt-1">
            <div>
              <div className="flex justify-between text-xs font-semibold mb-1.5">
                <span className="text-slate-300">Global Rate Limit (Emails / Second)</span>
                <span className="text-amber-400 font-mono font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                  {rateLimit} msgs/sec
                </span>
              </div>
              <input
                type="range"
                min="50"
                max="1000"
                step="50"
                value={rateLimit}
                onChange={(e) => setRateLimit(Number(e.target.value))}
                className="w-full h-2 sp-admin-inset rounded-lg appearance-none cursor-pointer accent-amber-500"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Controls the maximum concurrent dispatch capacity to prevent recipient ISP rate-limiting.
              </p>
            </div>

            <div className="pt-2 border-t border-white/5 space-y-3">
              <label className="flex items-center justify-between cursor-pointer p-2.5 rounded-xl hover:bg-white/[0.02] transition-colors">
                <div>
                  <p className="text-xs font-bold text-white">Strict RSA-2048 DKIM Enforcement</p>
                  <p className="text-[11px] text-slate-400">Reject unsigned custom domain dispatches</p>
                </div>
                <input
                  type="checkbox"
                  checked={dkimEnforce}
                  onChange={(e) => setDkimEnforce(e.target.checked)}
                  className="w-4 h-4 rounded border-white/10 sp-admin-inset text-amber-500 focus:ring-blue-500"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer p-2.5 rounded-xl hover:bg-white/[0.02] transition-colors">
                <div>
                  <p className="text-xs font-bold text-white">Inbound MX Mail Routing Engine</p>
                  <p className="text-[11px] text-slate-400">Process incoming emails and trigger customer webhooks</p>
                </div>
                <input
                  type="checkbox"
                  checked={inbound}
                  onChange={(e) => setInbound(e.target.checked)}
                  className="w-4 h-4 rounded border-white/10 sp-admin-inset text-amber-500 focus:ring-blue-500"
                />
              </label>

              <label className="flex items-center justify-between cursor-pointer p-2.5 rounded-xl hover:bg-white/[0.02] transition-colors">
                <div>
                  <p className="text-xs font-bold text-rose-400">Maintenance Mode</p>
                  <p className="text-[11px] text-slate-400">Pause customer dashboard access for platform upgrades</p>
                </div>
                <input
                  type="checkbox"
                  checked={maintenance}
                  onChange={(e) => setMaintenance(e.target.checked)}
                  className="w-4 h-4 rounded border-white/10 sp-admin-inset text-rose-500 focus:ring-rose-500"
                />
              </label>
            </div>

            <button
              onClick={handleSaveConfig}
              disabled={saving}
              className="w-full py-2.5 rounded-xl sp-admin-action font-black text-xs transition-all shadow-md shadow-blue-500/20 active:scale-95"
            >
              {saving ? "Updating Live Configuration..." : "Apply Cluster Configuration"}
            </button>
          </div>
        </div>

        {/* Runtime Diagnostics */}
        <div className="rounded-2xl border border-white/5 sp-admin-surface p-5 shadow-xl space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-400" />
            Runtime Environment & Host Specs
          </h3>

          <div className="space-y-2.5 pt-1 text-xs">
            <div className="flex justify-between py-2 border-b border-white/5">
              <span className="text-slate-400">Node Runtime</span>
              <span className="font-mono text-white font-bold">{data?.nodeVersion || "—"}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-white/5">
              <span className="text-slate-400">Process Uptime</span>
              <span className="font-mono text-emerald-400 font-bold">
                {data?.uptimeSeconds == null ? "—" : Math.floor(data.uptimeSeconds / 60) + " minutes"}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-white/5">
              <span className="text-slate-400">Heap Memory Usage</span>
              <span className="font-mono text-white">
                {data?.memoryUsage ? Math.round(data.memoryUsage.heapUsed / 1048576) + " MB / " + Math.round(data.memoryUsage.heapTotal / 1048576) + " MB" : "—"}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-white/5">
              <span className="text-slate-400">DKIM Signing Key</span>
              <span className="font-mono text-amber-400 font-bold">RSA-2048 SHA-256</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-slate-400">Database Engine</span>
              <span className="font-mono text-sky-400 font-bold">PostgreSQL via Prisma ORM</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
