"use client";

import { useState } from "react";
import type { DashboardInitialData } from "@/lib/data/dashboard-overview";

const labels = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
const axis = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const series = { delivered: "Delivered", total: "All messages", bounced: "Bounced" };

export default function ActivityChart({ activity }: Pick<DashboardInitialData, "activity">) {
  const [range, setRange] = useState(7);
  const [metric, setMetric] = useState<keyof typeof series>("delivered");
  const [active, setActive] = useState<number | null>(null);
  const rows = activity.slice(-range);
  const values = rows.map(row => row[metric]);
  const maximum = Math.max(...values, 1);
  const unit = Math.pow(10, Math.floor(Math.log10(maximum / 4)));
  const tick = Math.max(1, Math.ceil(maximum / 4 / unit) * unit);
  const percent = (i: number) => (i / Math.max(1, rows.length - 1)) * 100;
  const height = (n: number) => 100 - n / (4 * tick) * 100;
  const path = values.map((value, i) => (i ? "L" : "M") + percent(i) + "," + height(value)).join(" ");
  const hover = active !== null ? rows[active] : undefined;

  return <section className="ws-card ws-chart">
    <div className="ws-row">
      <h2>Email activity</h2>
      <select aria-label="Time period" value={range} onChange={e => { setRange(Number(e.target.value)); setActive(null); }}>
        {[7,14,30].map(days => <option key={days} value={days}>Last {days} days</option>)}
      </select>
    </div>
    <div className="ws-row mt-4">
      <div className="ws-series">
        {(Object.keys(series) as Array<keyof typeof series>).map(key =>
          <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{series[key]}</button>
        )}
      </div>
      <span className="text-xs text-slate-500">{hover ? labels.format(new Date(hover.day)) : "Period total"} · <b className="text-slate-800">
        {(hover ? hover[metric] : values.reduce((sum, n) => sum + n, 0)).toLocaleString("en")}
      </b></span>
    </div>
    {!rows.some(row => row.total) ? <div className="ws-empty min-h-48">No messages in this period.</div> :
      <div className="ws-graph" role="group" aria-label={series[metric] + " by day, UTC"}>
        {[0,1,2,3,4].map(n => <div key={n} style={{bottom: n * 25 + "%"}} className="ws-line"><span>{axis.format(tick * n)}</span></div>)}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="volume-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity=".2"/>
            <stop offset="100%" stopColor="currentColor" stopOpacity=".015"/>
          </linearGradient></defs>
          <path d={path + " L100,100 L0,100 Z"} fill="url(#volume-fill)"/>
          <path d={path} stroke="currentColor" strokeWidth="2.5" fill="none" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
        </svg>
        {rows.map((row, i) => {
          const date = labels.format(new Date(row.day));
          return <button key={row.day} className="ws-point" style={{left: percent(i) + "%", width: 100 / range + "%"}}
            aria-label={date + ", " + row[metric] + " " + series[metric]}
            onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)}>
            {(active === i || range === 7) && <i style={{top: height(row[metric]) + "%"}}/>}
            {[0, Math.round((range - 1) / 3), Math.round((range - 1) * 2 / 3), range - 1].includes(i) && <span>{date}</span>}
          </button>;
        })}
      </div>}
  </section>;
}
