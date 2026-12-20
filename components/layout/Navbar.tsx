"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, Menu, X, LogOut, PanelsTopLeft, ShoppingBag } from "lucide-react";
import { SendportLogo } from "@/components/brand/Logo";
import { CURRENCIES, SupportedCurrency } from "@/lib/payments/currencies";


type Props = {
  activeCurrency?: SupportedCurrency;
  onCurrencyChange?: (c: SupportedCurrency) => void;
  dark?: boolean;
};

export function Navbar({ activeCurrency = "USD", onCurrencyChange }: Props) {
  const router = useRouter();
  const path = usePathname();
  const [mobile, setMobile] = useState(false);
  const [integrations, setIntegrations] = useState(false);
  const header = useRef<HTMLElement>(null);
  const [user, setUser] = useState<{ admin: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/auth/navigation", { signal: controller.signal, cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(data => setUser(data?.authenticated ? data.user : null))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const close = () => { setMobile(false); setIntegrations(false); };
    const outside = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (integrations) {
        setIntegrations(false);
        header.current?.querySelector<HTMLButtonElement>("[aria-controls=sp-integrations]")?.focus();
      } else if (mobile) {
        close();
        header.current?.querySelector<HTMLButtonElement>("[aria-controls=sp-links]")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", key);
    };
  }, [mobile, integrations]);

  async function logout() {
    const res = await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    if (!res?.ok) { window.alert("Sign out failed. Please try again."); return; }
    try { localStorage.removeItem("sendport_user"); } catch {}
    setUser(null);
    router.push("/login");
    router.refresh();
  }
  const link = (url: string, title: string) => <Link prefetch={false} href={url} key={url}
    aria-current={path === url ? "page" : undefined}
    onClick={() => { setMobile(false); setIntegrations(false); }}>{title}</Link>;
  return <header className="sp-nav" ref={header}>
    <a className="sp-skip" href="#sp-main">Skip to content</a>
    <div className="sp-wrap sp-bar">
      <Link prefetch={false} href="/" className="sp-wordmark"><SendportLogo showText={false} size={32}/>GetSendport</Link>
      <nav id="sp-links" className={mobile ? "sp-links sp-open" : "sp-links"} aria-label="Main">
        {link("/features","Features")}
        <div className="sp-integrate">
          <button type="button" aria-expanded={integrations} aria-controls="sp-integrations" onClick={() => setIntegrations(!integrations)}>Integrations <ChevronDown size={14}/></button>
          <div id="sp-integrations" hidden={!integrations}>
            <Link prefetch={false} href="/integrations/wordpress"><PanelsTopLeft size={17}/>WordPress</Link>
            <Link prefetch={false} href="/integrations/shopify"><ShoppingBag size={17}/>Shopify</Link>
          </div>
        </div>
        {link("/pricing","Pricing")}{link("/docs","Docs")}{link("/blog","Blog")}{link("/status","Status")}
        {user && user.admin && link("/admin","Admin")}
        {onCurrencyChange && <label className="sp-mobile-currency">Currency <select value={activeCurrency} onChange={e=>onCurrencyChange(e.target.value as SupportedCurrency)}>{Object.keys(CURRENCIES).map(c=><option key={c}>{c}</option>)}</select></label>}
        {!user && <span className="sp-mobile">{link("/login","Log in")}</span>}
      </nav>
      <div className="sp-actions">
        {onCurrencyChange && <select className="sp-currency" aria-label="Display currency" value={activeCurrency} onChange={e=>onCurrencyChange(e.target.value as SupportedCurrency)}>
          {Object.keys(CURRENCIES).map(k=><option key={k}>{k}</option>)}
        </select>}
        {user ? <><Link prefetch={false} className="sp-nav-cta" href="/dashboard">Dashboard</Link><button onClick={logout} aria-label="Sign out"><LogOut size={17}/></button></> :
          <><Link prefetch={false} className="sp-login" href="/login">Log in</Link><Link prefetch={false} className="sp-nav-cta" href="/signup">Sign up</Link></>}
        <button type="button" className="sp-menu" onClick={()=>{setMobile(!mobile);setIntegrations(false)}} aria-expanded={mobile} aria-controls="sp-links" aria-label={mobile?"Close navigation":"Open navigation"}>{mobile?<X size={22}/>:<Menu size={22}/>}</button>
      </div>
    </div>
  </header>;
}
