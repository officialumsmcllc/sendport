"use client";

import { useEffect, useState } from "react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Activity } from "lucide-react";
import Link from "next/link";

export default function StatusPage() {
  const [check, setCheck] = useState<{ ms: number | null; time: string }>();
  useEffect(() => {
    let alive = true;
    let controller: AbortController;
    async function measure() {
      controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 9000);
      const start = performance.now();
      let ms = null;
      try {
        const r = await fetch("/api/health", { cache:"no-store", signal:controller.signal });
        if (r.ok && (await r.json()).status === "ok") ms = Math.round(performance.now()-start);
      } catch { /* A network error cannot distinguish downtime from lost connectivity. */ }
      finally { window.clearTimeout(timeout); }
      if (alive) setCheck({ms,time:new Date().toLocaleTimeString()});
    }
    void measure();
    const timer = window.setInterval(measure,30000);
    return () => { alive=false; window.clearInterval(timer); controller.abort(); };
  },[]);
  return <div className="sp-public sp-inner">
    <Navbar/>
    <main id="sp-main" className="sp-wrap sp-status">
      <Activity size={34} color="#87b5ff"/>
      <h1>Service status</h1>
      <p>Every 30 seconds your browser checks whether the GetSendport web service responds.</p>
      <section aria-label="Service checks">
        <div><h2>Web service</h2><span role="status" className={check?.ms != null ? "text-emerald-300":"text-amber-200"}>
          {!check?"Checking…":check.ms===null?"Check failed":"Reachable"}</span></div>
        <p>{check ? "Last checked at "+check.time+(check.ms===null?". Check your connection or try again shortly.":" · "+check.ms+" ms round trip"):"Waiting for a response…"}</p>
        {["Outbound email delivery","SMTP relay","Inbound mail and webhooks","Domain verification"].map(service=>
          <div key={service}><h2>{service}</h2><span>Not monitored</span></div>)}
      </section>
      <p>This check measures the web service only. For a specific message, review your <Link href="/dashboard/logs">email logs</Link> or <Link href="/contact">contact support</Link>.</p>
    </main><Footer/>
  </div>;
}
