"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, Code2, Mail, Radio, Users, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { Flight } from "@/components/landing/Flight";
import { CodePlayground } from "@/components/landing/CodePlayground";
import { ReactEmailPlayground } from "@/components/landing/ReactEmailPlayground";
import { WebhookSimulator } from "@/components/landing/WebhookSimulator";
import { AudienceWidget } from "@/components/landing/AudienceWidget";
import { DeliverabilityGrid } from "@/components/landing/DeliverabilityGrid";
import { HOMEPAGE_FAQS } from "@/lib/content/faqs";
import { siteConfig } from "@/lib/config/site";
import { formatPrice, type SupportedCurrency } from "@/lib/payments/currencies";

const demos = [
  ["Send with code", Code2, CodePlayground], ["Email preview", Mail, ReactEmailPlayground],
  ["Webhook simulator", Radio, WebhookSimulator], ["Audiences", Users, AudienceWidget],
  ["Deliverability", ShieldCheck, DeliverabilityGrid],
] as const;

export default function HomePage() {
  const [currency,setCurrency] = useState<SupportedCurrency>("USD");
  const [tab,setTab] = useState(0);
  return <div className="sp-public sp-home">
    <Navbar activeCurrency={currency} onCurrencyChange={setCurrency}/>
    <main id="sp-main">
      <section className="sp-hero">
        <div className="sp-wrap sp-launch">
          <div className="sp-lead">
            <h1>Email delivery <br/>for developers.</h1>
            <p>Send transactional emails and campaigns via API or SMTP. Track deliveries, opens and bounces in one place.</p>
            <div className="sp-buttons">
              <Link prefetch={false} className="sp-button sp-primary" href="/signup">Start for free <ArrowRight size={18}/></Link>
              <Link prefetch={false} className="sp-button" href="/docs"><BookOpen size={17}/>Read the docs</Link>
            </div>
            <div className="sp-benefits"><span><Check/>100 free emails a day</span><span><Check/>1 verified domain</span></div>
          </div>
          <Flight/>
        </div>
      </section>
      <div className="sp-demo" id="playground">
        <div className="sp-wrap">
          <div className="sp-tabs" role="group" aria-label="Explore GetSendport">
            {demos.map(([name,Icon],i)=><button key={name} aria-pressed={tab===i} aria-controls={"example-"+i} onClick={()=>setTab(i)}><Icon size={17}/>{name}</button>)}
          </div>
          {demos.map(([name,,Panel],i)=><div className="sp-example" key={name} id={"example-"+i} hidden={i!==tab}><Panel/></div>)}
        </div>
      </div>
      <section className="sp-wrap sp-block" id="pricing">
        <div className="sp-row"><h2>Start with 100 emails a day.</h2><Link prefetch={false} href="/pricing">Compare plans <ArrowUpRight size={16}/></Link></div>
        <div className="sp-plans">
          {siteConfig.pricingTiers.map((plan,i)=><div key={plan.id}>
            <h3>{plan.name}</h3>
            <p><strong>{formatPrice(plan.price.USD,currency)}</strong>{i>0 && " / month"}</p>
            <p>{plan.dailyLimit}</p>
            <p>{["One sending domain","Up to five domains","Unlimited domains"][i]}</p>
            <Link prefetch={false} className={"sp-button "+(i===1?"sp-primary":"")} href={i?"/signup?plan="+plan.id.toLowerCase():"/signup"}>{i?"Choose "+plan.name:"Start for free"}</Link>
          </div>)}
        </div>
      </section>
      <section className="sp-wrap sp-block sp-questions">
        <div><h2>Common questions</h2><Link prefetch={false} href="/contact">Contact support <ArrowUpRight size={16}/></Link></div>
        <div>{HOMEPAGE_FAQS.map(({q,a})=><details key={q}><summary>{q}<ChevronDown size={18}/></summary><p>{a}</p></details>)}</div>
      </section>
      <section className="sp-wrap sp-bottom"><h2>Send your first email.</h2><Link prefetch={false} className="sp-button sp-primary" href="/signup">Create an account <ArrowRight size={18}/></Link></section>
    </main>
    <Footer/>
  </div>;
}
