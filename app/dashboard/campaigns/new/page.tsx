"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Users } from "lucide-react";

type Audience = { id: string; name: string; contacts_count: number };

export default function NewCampaignPage() {
  const [lists, setLists] = useState<Audience[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  async function load() {
    setState("loading");
    try {
      const response = await fetch("/api/v1/audiences", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const json = await response.json();
      if (!Array.isArray(json.data)) throw new Error();
      setLists(json.data);
      setState("ready");
    } catch { setState("error"); }
  }
  useEffect(() => { void load(); }, []);

  return <div className="space-y-6 max-w-3xl mx-auto">
    <div className="ws-heading">
      <div><h1>Create campaign</h1><p>Choose an audience, then write your email. Only subscribed contacts will receive it.</p></div>
    </div>
    <section className="ws-card">
      <div className="ws-row ws-title"><h2>Choose an audience</h2><Link href="/dashboard/audiences">Manage audiences <ArrowRight size={15}/></Link></div>
      {state === "loading" ? <p className="ws-empty">Loading audiences…</p> :
        state === "error" ? <div className="ws-empty" role="alert">Unable to load audiences.<button className="ws-button" onClick={load}>Retry</button></div> :
        !lists.length ? <div className="ws-empty">Create an audience and add contacts first.<Link className="ws-button ws-primary" href="/dashboard/audiences">Open audiences</Link></div> :
        lists.map(list => (
          <Link key={list.id} className="ws-list-item" href={"/dashboard/audiences?compose=" + encodeURIComponent(list.id)}>
            <Users size={18}/><div className="min-w-0 flex-1"><strong className="block truncate">{list.name}</strong>
              <span className="text-slate-500">{list.contacts_count.toLocaleString()} contacts</span></div>
            <span>{list.contacts_count ? "Compose" : "Add contacts"}</span><ArrowRight size={15}/>
          </Link>
        ))}
    </section>
    <Link href="/dashboard/campaigns" className="text-sm font-medium text-slate-600">Back to campaigns</Link>
  </div>;
}
