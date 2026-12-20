"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Users, CreditCard, Mail, Globe2, CheckCircle2, ArrowRight, RefreshCw,
  Sparkles, ChevronRight, SlidersHorizontal, BookUser,
} from "lucide-react";
import DeliveryChart from "./DeliveryChart";
import MailHealth from "./MailHealth";
import type { AdminInitialData } from "@/lib/data/admin-overview";

export default function AdminDashboardClient({ initialData }: { initialData: AdminInitialData }) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(initialData);
  const [autoSync, setAutoSync] = useState(true);
  const [lastSynced, setLastSynced] = useState<string>("");

  const [syncError, setSyncError] = useState(false);
  const inFlight = React.useRef(false);

  // Quick Plan Upgrade Modal State
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [targetUserEmail, setTargetUserEmail] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<"STARTER" | "GROWTH" | "SCALE_PRO">("GROWTH");
  const [customQuota, setCustomQuota] = useState<number>(3000);
  const [updatingUser, setUpdatingUser] = useState(false);
  const [upgradeSuccessMsg, setUpgradeSuccessMsg] = useState<string | null>(null);

  const fetchOverview = async (showLoading = true) => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      if (showLoading) setLoading(true);
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (!res.ok) throw new Error("Refresh failed");
      const json = await res.json();
      setData(json);
      setSyncError(false);
      setLastSynced(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    } catch (e) {
      setSyncError(true);
      console.error("Failed to load admin overview:", e);
    } finally {
      inFlight.current = false;
      if (showLoading) setLoading(false);
    }
  };

  // 10-second silent background poller
  useEffect(() => {
    if (!autoSync) return;
    const timer = setInterval(() => {
      fetchOverview(false);
    }, 10000);
    return () => clearInterval(timer);
  }, [autoSync]);

  const handleQuickPlanChange = async () => {
    if (!targetUserEmail.trim()) return;
    setUpdatingUser(true);
    setUpgradeSuccessMsg(null);
    try {
      const res = await fetch("/api/admin/users/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: targetUserEmail.trim(),
          plan: selectedPlan,
          dailyQuota: customQuota,
        }),
      });
      const resData = await res.json();
      if (res.ok) {
        setUpgradeSuccessMsg(`Success! ${targetUserEmail} updated to ${selectedPlan} (${customQuota.toLocaleString()} emails/day).`);
        fetchOverview(false);
        setTimeout(() => {
          setShowUpgradeModal(false);
          setUpgradeSuccessMsg(null);
          setTargetUserEmail("");
        }, 2000);
      } else {
        alert(resData.error || "Failed to update user plan.");
      }
    } catch {
      alert("Network error updating user plan.");
    } finally {
      setUpdatingUser(false);
    }
  };

  const { metrics: m, recentSignups, recentAuditLogs } = data;
  const count = (n: number) => n.toLocaleString("en");
  const stats = [
    { label: "Emails logged", value: count(m.totalEmails), detail: count(m.todayEmails) + " today (UTC)", icon: Mail, href: "/admin/logs" },
    { label: "Delivery rate", value: m.deliveryRate, detail: m.totalEmails ? m.bounceRate + " bounced" : "No emails yet", icon: CheckCircle2, href: "/admin/analytics" },
    { label: "Workspaces", value: count(m.totalWorkspaces), detail: count(m.totalUsers) + " users", icon: Users, href: "/admin/users" },
    { label: "Est. revenue", value: "$" + count(m.revenueUsd), detail: "PKR " + count(m.revenuePkr), icon: CreditCard, href: "/admin/analytics" },
  ];
  const plans = Object.entries(m.planCounts);

  return (
    <div className="sp-admin-overview">
      <div className="sp-admin-heading">
        <div>
          <h1>Overview</h1>
          <p>{lastSynced ? "Updated " + lastSynced : "Email delivery and account activity"}</p>
        </div>
        <div className="flex items-center flex-wrap gap-2">
          <button className="sp-admin-btn" aria-pressed={autoSync} onClick={() => setAutoSync(!autoSync)} title="Auto-refresh every 10 seconds">
            <span className={"w-2 h-2 rounded-full " + (autoSync ? "bg-emerald-400" : "bg-slate-500")}/>
            {autoSync ? "Auto · 10s" : "Paused"}
          </button>
          <button aria-label="Refresh overview" title="Refresh overview" className="sp-admin-btn" onClick={() => fetchOverview()} disabled={loading}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""}/>
          </button>
          <button className="sp-admin-btn sp-admin-primary" onClick={() => setShowUpgradeModal(true)}><SlidersHorizontal size={15}/> Change plan</button>
        </div>
      </div>

      {(syncError || data.unavailable) && <p className="text-amber-300" role="alert">
        {data.unavailable ? "Overview unavailable. Refresh to try again." : "Refresh failed. Showing the last available data."}
      </p>}
      {!data.unavailable && <>
        <div className="sp-admin-card sp-admin-stats">
          {stats.map(stat => <Link key={stat.label} href={stat.href}>
            <div className="flex gap-2 items-center"><stat.icon size={16}/>{stat.label}</div>
            <strong>{stat.value}</strong>
            <span>{stat.detail}</span>
          </Link>)}
        </div>
        <div className="sp-admin-columns">
          <section className="sp-admin-card">
            <div className="sp-admin-title"><h2>Email activity</h2><Link href="/admin/logs">View logs <ArrowRight size={14}/></Link></div>
            <DeliveryChart volume={data.volume}/>
          </section>
          <section className="sp-admin-card">
            <div className="sp-admin-title"><h2>Operations</h2><Link href="/admin/system">Infrastructure <ArrowRight size={14}/></Link></div>
            <div className="sp-admin-rows">
              <Link href={m.pendingPaymentsCount ? "/admin/payments?status=PENDING" : "/admin/payments?status=ALL"}><CreditCard size={16}/>Pending payments
                <b className={m.pendingPaymentsCount ? "text-amber-300" : ""}>{count(m.pendingPaymentsCount)}</b><ChevronRight size={14}/></Link>
              <Link href="/admin/domains"><Globe2 size={16}/>Verified domains<b>{count(m.verifiedDomains)} / {count(m.totalDomains)}</b><ChevronRight size={14}/></Link>
              <Link href="/admin/contacts"><BookUser size={16}/>{count(m.totalAudiences)} audiences<b>{count(m.totalContacts)} contacts</b><ChevronRight size={14}/></Link>
              <MailHealth/>
            </div>
          </section>
        </div>

        <div className="sp-admin-columns">
          <section className="sp-admin-card">
            <div className="sp-admin-title"><h2>Recent signups</h2><Link href="/admin/users">All users <ArrowRight size={14}/></Link></div>
            {!recentSignups.length ? <p className="sp-admin-empty">No accounts yet.</p> :
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead><tr><th>Account</th><th>Plan</th><th>Validity</th><th>Joined</th></tr></thead>
                  <tbody>{recentSignups.map(user => {
                    const ws = user.workspaces?.[0]?.workspace;
                    const days = ws?.planExpiresAt ? Math.ceil((Date.parse(ws.planExpiresAt) - Date.now()) / 86400000) : null;
                    const expired = ws?.isPlanExpired || (days !== null && days <= 0);
                    return <tr key={user.id}>
                      <td><div className="flex gap-3 items-center">
                        <span className="sp-admin-avatar">{(user.name || user.email)[0].toUpperCase()}</span>
                        <div className="max-w-[220px]">
                          {user.name && <div className="truncate font-medium">{user.name}</div>}
                          <div className="text-slate-400 truncate" title={user.email}>{user.email}</div>
                        </div>
                      </div></td>
                      <td className="capitalize">{(ws?.plan || "Starter").toLowerCase().replaceAll("_", " ")}</td>
                      <td suppressHydrationWarning className={expired ? "text-rose-300" : "text-slate-400"}>
                        {expired ? "Expired" : days === null ? "No expiry" : days + "d left"}
                      </td>
                      <td className="text-slate-400">{new Date(user.createdAt).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}</td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>}
          </section>
          <div className="grid gap-5 content-start min-w-0">
            <section className="sp-admin-card">
              <div className="sp-admin-title"><h2>Workspace plans</h2><Link href="/admin/subscriptions">Subscriptions <ArrowRight size={14}/></Link></div>
              <div className="sp-admin-plans">
                {plans.map(([plan, num]) => <div key={plan}>
                  <span className="capitalize">{plan.toLowerCase().replaceAll("_", " ")}</span>
                  <span className="bg-slate-700 rounded h-1.5"><span className="block rounded h-full bg-blue-400" style={{width: (m.totalWorkspaces ? num / m.totalWorkspaces : 0) * 100 + "%"}}/></span>
                  <span>{count(num)}</span>
                </div>)}
              </div>
            </section>
            <section className="sp-admin-card">
              <div className="sp-admin-title"><h2>Recent actions</h2><Link href="/admin/audit">Audit log <ArrowRight size={14}/></Link></div>
              {!recentAuditLogs.length && <p className="sp-admin-empty">No recent actions.</p>}
              {recentAuditLogs.slice(0, 4).map(log => <div key={log.id} className="sp-admin-event">
                <div className="min-w-0"><div className="truncate capitalize" title={log.action}>{log.action.toLowerCase().replaceAll("_", " ")}</div>
                  <div className="truncate text-xs text-slate-400">{log.user?.email || "System"}</div></div>
                <time className="text-slate-400 text-xs whitespace-nowrap" suppressHydrationWarning>{new Date(log.createdAt).toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"})}</time>
              </div>)}
            </section>
          </div>
        </div>
      </>}

      {showUpgradeModal && (
        <dialog className="sp-admin-search" aria-label="Change plan" ref={el => { if (el && !el.open) el.showModal(); }} onClose={() => setShowUpgradeModal(false)}>
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1424] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/5 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-400" /> Change plan and daily limit
              </h3>
              <button
                aria-label="Close plan editor"
                onClick={() => setShowUpgradeModal(false)}
                className="text-slate-400 hover:text-white text-xs font-bold p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {upgradeSuccessMsg && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{upgradeSuccessMsg}</span>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Customer email</label>
                <input
                  type="email" aria-label="Customer email"
                  autoFocus
                  placeholder="e.g. user@example.com"
                  value={targetUserEmail}
                  onChange={(e) => setTargetUserEmail(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#080d19] px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-blue-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Plan</label>
                <div className="grid grid-cols-3 gap-2">
                  {(["STARTER", "GROWTH", "SCALE_PRO"] as const).map((tier) => (
                    <button
                      key={tier}
                      type="button" aria-pressed={selectedPlan === tier}
                      onClick={() => {
                        setSelectedPlan(tier);
                        if (tier === "STARTER") setCustomQuota(100);
                        if (tier === "GROWTH") setCustomQuota(3000);
                        if (tier === "SCALE_PRO") setCustomQuota(10000);
                      }}
                      className={`py-2.5 rounded-xl border text-center font-bold text-xs transition-all cursor-pointer ${
                        selectedPlan === tier
                          ? "bg-blue-600 text-white border-blue-400 shadow-sm"
                          : "bg-[#080d19] border-white/5 text-slate-400 hover:text-white"
                      }`}
                    >
                      {tier.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">Daily email limit</label>
                <input
                  type="number" aria-label="Daily email limit"
                  value={customQuota}
                  onChange={(e) => setCustomQuota(parseInt(e.target.value, 10) || 100)}
                  className="w-full rounded-xl border border-white/10 bg-[#080d19] px-3.5 py-2.5 font-mono text-xs text-white focus:border-blue-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-white/5">
              <button
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                className="px-4 py-2 rounded-xl border border-white/5 bg-transparent text-xs font-semibold text-slate-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={updatingUser || !!upgradeSuccessMsg || !targetUserEmail.trim()}
                onClick={handleQuickPlanChange}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-sm"
              >
                {updatingUser ? "Updating..." : "Update plan"}
              </button>
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
