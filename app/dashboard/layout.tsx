"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SendportLogo } from "@/components/brand/Logo";
import { isSuperAdminUser } from "@/lib/auth/admin-guard";
import {
  LayoutDashboard, Globe, Server, KeyRound, Send, Sparkles, FileCode, Split, Inbox,
  ShieldCheck, Ban, CreditCard, Lock, Menu, X, LogOut, ChevronRight, Flame, UserCheck,
  Gift, CheckCircle2, Users, Megaphone, Plus, PanelLeft, Link2, BookOpen, Building2,
} from "lucide-react";
import "./workspace.css";

const navigation = [
  { group: "", items: [["Overview", "", LayoutDashboard]] },
  { group: "Email", items: [
    ["Campaigns", "campaigns", Megaphone], ["Audiences", "audiences", Users],
    ["Templates", "templates", FileCode], ["Email logs", "logs", ShieldCheck],
  ] },
  { group: "Infrastructure", items: [
    ["Domains", "domains", Globe], ["SMTP credentials", "smtp", Server],
    ["API keys", "api-keys", KeyRound], ["API playground", "playground", Send],
    ["Inbound routing", "inbound", Inbox], ["Deliverability", "deliverability", Flame],
    ["Suppressions", "suppressions", Ban],
  ] },
  { group: "Tools", items: [
    ["Email verifier", "verifier", CheckCircle2], ["Spam cleaner", "ai-assistant", Sparkles],
    ["Link checker", "link-checker", Link2], ["A/B testing", "ab-testing", Split],
  ] },
  { group: "Account", items: [
    ["Billing", "billing", CreditCard], ["Referrals", "referrals", Gift], ["Security", "security", Lock],
  ] },
] as const;

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (e) {
      console.error(e);
    }
    try {
      localStorage.removeItem("sendport_user");
    } catch (e) {}
    router.push("/login");
    router.refresh();
  };

  const [user, setUser] = useState<{
    id: string;
    email: string;
    name?: string | null;
    role: string;
    workspaces?: {
      workspace: {
        id: string;
        name: string;
        plan: string;
        dailyQuota: number;
        usedToday: number;
        planExpiresAt?: string | Date | null;
        isPlanExpired?: boolean;
      };
    }[];
  } | null>(null);

  React.useEffect(() => {
    // Background fresh telemetry fetch
    const fetchUser = () => {
      fetch("/api/auth/me")
        .then((res) => {
          if (!res.ok) {
            return null;
          }
          return res.json();
        })
        .then((data) => {
          if (data?.user) {
            setUser(data.user);
            try {
              localStorage.setItem("sendport_user", JSON.stringify(data.user));
            } catch (_) {}
          }
        })
        .catch(() => {});
    };

    fetchUser();
    const interval = setInterval(fetchUser, 30000);
    return () => clearInterval(interval);
  }, []);

  const [compact, setCompact] = useState(false);
  const current = pathname.split("/")[2] || "";
  const section = navigation.find(section => section.items.some(item => item[1] === current));
  const title = section?.items.find(item => item[1] === current)?.[0] || "Workspace";
  const ws = user?.workspaces?.[0]?.workspace;
  const expired = ws?.isPlanExpired || (ws?.planExpiresAt && new Date(ws.planExpiresAt).getTime() <= Date.now());
  const renewal = ws?.planExpiresAt ? new Date(ws.planExpiresAt).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" }) : "";
  const limit = ws?.dailyQuota ?? 0;
  const used = ws?.usedToday ?? 0;

  React.useEffect(() => {
    try { setCompact(localStorage.getItem("sendport_sidebar") === "compact"); } catch {}
  }, []);
  React.useEffect(() => { setMobileNavOpen(false); }, [pathname]);
  React.useEffect(() => {
    if (!mobileNavOpen) return;
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = before; };
  }, [mobileNavOpen]);

  const close = () => setMobileNavOpen(false);
  const toggle = () => {
    setCompact(!compact);
    try { localStorage.setItem("sendport_sidebar", compact ? "full" : "compact"); } catch {}
  };

  const sidebar = (small: boolean, mobile = false) => (
    <div className={small ? "ws-side ws-compact" : "ws-side"}>
      <div className="ws-brand">
        <Link href="/" aria-label="Sendport website"><SendportLogo size={30} showText={false}/>{!small && "Sendport"}</Link>
        {mobile && <button onClick={close} aria-label="Close navigation"><X size={20}/></button>}
      </div>
      <Link href="/dashboard/campaigns/new" onClick={close} className="ws-button ws-primary ws-create"
        aria-label="Create campaign" title="Create campaign"><Plus size={18}/>{!small && "Create campaign"}</Link>
      <nav aria-label="Workspace navigation">
        {navigation.map(({group, items}) => (
          <div key={group}>
            {group && !small && <h2>{group}</h2>}
            {items.map(([label, path, Icon]) => (
              <Link key={path} href={path ? "/dashboard/" + path : "/dashboard"} onClick={close}
                aria-label={label} aria-current={path === current ? "page" : undefined} title={small ? label : undefined}>
                <Icon size={17}/>{!small && label}
              </Link>
            ))}
          </div>
        ))}
        {isSuperAdminUser(user?.email, user?.role) && <Link href="/admin" title="Admin portal" aria-label="Admin portal" onClick={close}>
          <UserCheck size={17}/>{!small && "Admin portal"}
        </Link>}
      </nav>
      <div className="ws-footer">
        {!small && ws && (
          <Link href={expired ? "/dashboard/billing?renew=true#payment-section" : "/dashboard/billing"} onClick={close} className="ws-usage">
            <div><strong>{ws.plan.replaceAll("_", " ")}</strong><span>{expired ? "Expired · Renew" : "Manage plan"}</span></div>
            <progress aria-label="Daily email usage" max={Math.max(1, limit)} value={Math.min(used,limit)}/>
            <div>{used.toLocaleString("en")} of {limit.toLocaleString("en")} emails today</div>
            {renewal && !expired && <div className="mt-1">Valid until {renewal}</div>}
          </Link>
        )}
        <div className="flex gap-2 items-center">
          {!small && <>
            <span className="ws-avatar">{(user?.name || user?.email || "U")[0].toUpperCase()}</span>
            <div className="flex-1 min-w-0"><div className="truncate font-semibold">{user?.name || "My account"}</div>
              <div className="truncate text-xs text-slate-500" title={user?.email}>{user?.email}</div>
            </div>
          </>}
          <button className="ws-icon" onClick={handleLogout} title="Sign out" aria-label="Sign out"><LogOut size={17}/></button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="ws-shell">
      <aside className="hidden lg:block">{sidebar(compact)}</aside>
      {mobileNavOpen && (
        <dialog className="ws-drawer" aria-label="Navigation" onClose={close}
          ref={el => { if (el && !el.open) el.showModal(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
          {sidebar(false, true)}
        </dialog>
      )}
      <div className="flex-1 min-w-0">
        <header className="ws-bar">
          <button className="ws-icon hidden lg:inline-flex" onClick={toggle} aria-expanded={!compact} aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}><PanelLeft size={18}/></button>
          <button className="ws-icon inline-flex lg:hidden" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={20}/></button>
          <span className="hidden sm:flex items-center gap-2 min-w-0">
            <Building2 size={16}/><span className="truncate max-w-48">{ws?.name || "My workspace"}</span>
            <ChevronRight size={14}/>
          </span>
          <span className="truncate text-slate-800 font-medium">{title}</span>
          <Link href="/docs" className="ml-auto inline-flex items-center gap-2" aria-label="API documentation">
            <BookOpen size={16}/><span className="hidden sm:inline">API docs</span>
          </Link>
          <Link href="/dashboard/playground" className="ws-button hidden sm:inline-flex"><Send size={15}/> API playground</Link>
          <Link href="/dashboard/campaigns/new" className="ws-button ws-primary inline-flex sm:hidden"><Plus size={15}/> Campaign</Link>
        </header>
        <main className="ws-main">{children}</main>
      </div>
    </div>
  );
}
