"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SendportLogo } from "@/components/brand/Logo";
import { isSuperAdminUser } from "@/lib/auth/admin-guard";
import {
  CreditCard, Users, ShieldCheck, BarChart3, Server, Tag, Megaphone, LogOut,
  Menu, X, ExternalLink, ChevronRight, Globe2, Mail, Sparkles, Search, BookUser,
  FileText, MessageSquare, Send, Sliders, PanelLeft, LayoutDashboard, ArrowLeft,
} from "lucide-react";
import "./admin.css";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [adminUser, setAdminUser] = useState<{ id: string; email: string; name?: string; role: string } | null>(null);
  const [pendingSlipsCount, setPendingSlipsCount] = useState<number>(0);
  const [newTicketsCount, setNewTicketsCount] = useState<number>(0);

  // Command Palette State
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteSearch, setPaletteSearch] = useState("");
  const [paletteSelectedIndex, setPaletteSelectedIndex] = useState(0);

  const [compact, setCompact] = useState(false);
  const navSections = [
    { title: "", items: [
      { label: "Overview", href: "/admin", icon: LayoutDashboard, description: "Overview Live cluster throughput, KPIs & real-time telemetry", category: "Operations" },
    ] },
    { title: "Customers", items: [
      { label: "Users", href: "/admin/users", icon: Users, description: "Users & Quotas Plan switches, RBAC & custom send limits", category: "Tenants" },
      { label: "Support", href: "/admin/support", icon: MessageSquare, badge: newTicketsCount, description: "Support Tickets Customer inquiries & direct DKIM email replies", category: "Support" },
    ] },
    { title: "Email", items: [
      { label: "Campaigns", href: "/admin/campaigns", icon: Send, description: "Campaigns Bulk campaigns, delivery progress & queue telemetry", category: "Delivery" },
      { label: "Email logs", href: "/admin/logs", icon: Mail, description: "Email Logs Inspect message IDs, latency & bounces", category: "Delivery" },
      { label: "Domains", href: "/admin/domains", icon: Globe2, description: "Domains & DKIM DKIM, SPF, BIMI and DoH verification records", category: "Infrastructure" },
      { label: "Contacts", href: "/admin/contacts", icon: BookUser, description: "Contacts & Lists Global directory of customer audiences & leads", category: "Audience" },
      { label: "Templates", href: "/admin/templates", icon: FileText, description: "Email Templates Audit & inspect customer HTML templates", category: "Content" },
    ] },
    { title: "Billing", items: [
      { label: "Payments", href: "/admin/payments", icon: CreditCard, badge: pendingSlipsCount, description: "Payments & Slips Review manual bank & crypto transfers", category: "Billing" },
      { label: "Subscriptions", href: "/admin/subscriptions", icon: Sparkles, description: "Subscriptions Active recurring subscriptions ledger", category: "Billing" },
      { label: "Coupons", href: "/admin/coupons", icon: Tag, description: "Promo Codes Promotional credit codes & vouchers", category: "Billing" },
      { label: "Analytics", href: "/admin/analytics", icon: BarChart3, description: "Revenue Analytics Platform revenue & volume projections", category: "Finance" },
    ] },
    { title: "System", items: [
      { label: "Infrastructure", href: "/admin/system", icon: Server, description: "Infrastructure & MTA SMTP relay daemon & node diagnostics", category: "System" },
      { label: "Broadcasts", href: "/admin/broadcasts", icon: Megaphone, description: "System Broadcasts Announcements & system notifications", category: "System" },
      { label: "SEO", href: "/admin/seo", icon: Globe2, description: "SEO & Rankings Live GSC keyword rankings, Googlebot indexing & AI Rank Doctor", category: "Growth" },
      { label: "Audit log", href: "/admin/audit", icon: ShieldCheck, description: "Security & Audit Immutable root access & login journal", category: "Security" },
      { label: "Settings", href: "/admin/settings", icon: Sliders, description: "System Settings Cryptomus crypto keys, database settings & cluster rules", category: "Settings" },
    ] },
  ];
  const navItems = navSections.flatMap((s) => s.items);

  // Derive current breadcrumb label
  const currentNavItem = navItems.find((item) => item.href === pathname);
  const pageTitle = currentNavItem?.label || "Admin";

  // Cmd+K / Ctrl+K keyboard shortcut listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setMobileNavOpen(false);
        setPaletteSelectedIndex(0);
        setPaletteOpen((prev) => !prev);
        setPaletteSelectedIndex(0);
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    // 1. Instant optimistic auth check from localStorage cache
    try {
      const cached = localStorage.getItem("sendport_user");
      if (cached) {
        const u = JSON.parse(cached);
        if (u && isSuperAdminUser(u.email, u.role)) {
          setAdminUser(u);
        }
      }
    } catch (e) {}

    // 2. Validate in background with server session without kicking user out
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) {
          const isSuper = isSuperAdminUser(data.user.email, data.user.role);
          if (!isSuper) {
            window.location.href = "/dashboard?error=unauthorized_admin_access";
          } else {
            setAdminUser(data.user);
            try {
              localStorage.setItem("sendport_user", JSON.stringify(data.user));
            } catch (e) {}
          }
        }
      })
      .catch(() => {});

    // 3. Fetch pending payment slips count for live badge
    fetch("/api/admin/payments")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.transactions) {
          const pending = data.transactions.filter((t: any) => t.status === "PENDING").length;
          setPendingSlipsCount(pending);
        }
      })
      .catch(() => {});

    // 4. Fetch new support tickets count for live badge
    fetch("/api/admin/support")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.counts?.new !== undefined) {
          setNewTicketsCount(data.counts.new);
        }
      })
      .catch(() => {});
  }, [pathname, router]);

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

  const filteredPaletteItems = navItems.filter(
    (item) =>
      item.label.toLowerCase().includes(paletteSearch.toLowerCase()) ||
      item.description?.toLowerCase().includes(paletteSearch.toLowerCase()) ||
      item.category.toLowerCase().includes(paletteSearch.toLowerCase())
  );

  const handlePaletteKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (filteredPaletteItems.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setPaletteSelectedIndex((prev) => (prev + 1) % filteredPaletteItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setPaletteSelectedIndex((prev) => (prev - 1 + filteredPaletteItems.length) % filteredPaletteItems.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = filteredPaletteItems[paletteSelectedIndex];
      if (target) {
        router.push(target.href);
        setPaletteOpen(false);
      }
    }
  };


  useEffect(() => {
    setMobileNavOpen(false);
    setPaletteOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!paletteOpen && !mobileNavOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [paletteOpen, mobileNavOpen]);

  const sidebar = (collapsed: boolean, mobile = false) => (
    <>
      <div className="sp-admin-brand">
        <Link href="/admin" aria-label="Sendport overview" onClick={() => setMobileNavOpen(false)}>
          <SendportLogo size={29} showText={false} />
          {!collapsed && <span>Sendport</span>}
        </Link>
        {mobile && <button aria-label="Close menu" onClick={() => setMobileNavOpen(false)}><X size={20}/></button>}
      </div>
      <nav aria-label="Administration" className="sp-admin-links">
        {navSections.map(section => (
          <div key={section.title}>
            {section.title && !collapsed && <h2>{section.title}</h2>}
            {section.items.map(item => (
              <Link key={item.href} href={item.href} aria-label={item.label}
                title={collapsed ? item.label : undefined} aria-current={pathname === item.href ? "page" : undefined}
                onClick={() => setMobileNavOpen(false)}>
                <item.icon size={17} />
                {!collapsed && item.label}
                {"badge" in item && (item.badge ?? 0) > 0 && <span className="sp-admin-count">{item.badge}</span>}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="sp-admin-account">
        <div className="flex items-center gap-2 min-w-0">
          {!collapsed && <>
            <span className="sp-admin-avatar">{(adminUser?.name || adminUser?.email || "A")[0].toUpperCase()}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{adminUser?.name || "Administrator"}</div>
              <div className="truncate text-xs text-slate-400" title={adminUser?.email}>{adminUser?.email || "Admin"}</div>
            </div>
          </>}
          <button className="sp-admin-icon" aria-label="Sign out" title="Sign out" onClick={handleLogout}><LogOut size={16}/></button>
        </div>
        {mobile && <Link className="sp-admin-btn mt-3 w-full" href="/dashboard"><ArrowLeft size={15}/> Customer dashboard</Link>}
      </div>
    </>
  );

  return (
    <div className="sp-admin-shell">
      <aside className={compact ? "sp-admin-side sp-admin-compact" : "sp-admin-side"}>{sidebar(compact)}</aside>
      {mobileNavOpen && (
        <dialog aria-label="Admin navigation" ref={el => { if (el && !el.open) el.showModal(); }}
          onClose={() => setMobileNavOpen(false)} className="sp-admin-drawer" onClick={e => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}>
          <div className="sp-admin-side">{sidebar(false, true)}</div>
        </dialog>
      )}
      <div className="min-w-0 flex-1">
        <header className="sp-admin-top">
          <button className="sp-admin-icon hidden lg:inline-flex" onClick={() => setCompact(!compact)}
            aria-label={compact ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!compact}><PanelLeft size={18}/></button>
          <button className="sp-admin-icon inline-flex lg:hidden" aria-label="Open menu" onClick={() => setMobileNavOpen(true)}><Menu size={20}/></button>
          <Link href="/admin" className="hidden sm:block">Admin</Link>
          <ChevronRight size={14} className="hidden sm:block"/>
          <span className="truncate font-medium text-slate-100">{pageTitle}</span>
          <button className="sp-admin-btn ml-auto" aria-label="Search admin pages" onClick={() => {
            setPaletteSelectedIndex(0); setPaletteSearch(""); setPaletteOpen(true);
          }}>
            <Search size={16}/><span className="hidden sm:block">Search pages</span><kbd className="hidden md:block">Ctrl K</kbd>
          </button>
          <Link className="sp-admin-btn hidden lg:inline-flex" href="/dashboard"><ArrowLeft size={15}/> Customer dashboard</Link>
          <Link className="sp-admin-icon inline-flex" title="Visit website" aria-label="Visit website" href="/" target="_blank" rel="noopener noreferrer"><ExternalLink size={17}/></Link>
        </header>
        <main className="sp-admin-main">{children}</main>
      </div>
      {paletteOpen && (
        <dialog className="sp-admin-search" aria-label="Search admin pages" ref={el => {
          if (el && !el.open) el.showModal();
        }} onClose={() => setPaletteOpen(false)} onClick={e => { if (e.target === e.currentTarget) setPaletteOpen(false); }}>
          <div>
            <div className="flex items-center gap-3 p-4 border-b border-white/10">
              <Search size={17}/>
              <input autoFocus aria-label="Search pages" className="bg-transparent flex-1 min-w-0 outline-none" placeholder="Search pages..."
                value={paletteSearch} onChange={e => { setPaletteSearch(e.target.value); setPaletteSelectedIndex(0); }}
                onKeyDown={handlePaletteKeyDown}/>
              <button aria-label="Close search" onClick={() => setPaletteOpen(false)}><X size={17}/></button>
            </div>
            <div className="overflow-y-auto max-h-[55dvh] p-2">
              {!filteredPaletteItems.length && <p className="p-4 text-slate-400">No matching pages. Try a different word.</p>}
              {filteredPaletteItems.map((item, i) => (
                <Link href={item.href} key={item.href} onClick={() => setPaletteOpen(false)}
                  ref={el => { if (i === paletteSelectedIndex) el?.scrollIntoView({block: "nearest"}); }}
                  className={"flex items-center gap-3 p-3 rounded-md hover:bg-white/5 " + (i === paletteSelectedIndex ? "bg-blue-500/15 text-blue-300" : "")}>
                  <item.icon size={17}/>{item.label}<span className="ml-auto text-xs text-slate-400">{item.category}</span>
                </Link>
              ))}
            </div>
          </div>
        </dialog>
      )}
    </div>
  );
}
