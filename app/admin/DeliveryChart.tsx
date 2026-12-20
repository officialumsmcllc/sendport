import type { AdminInitialData } from "@/lib/data/admin-overview";
import { useState } from "react";

const format = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const dayName = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });

export default function DeliveryChart({ volume }: Pick<AdminInitialData, "volume">) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...volume.map(row => row.total));
  if (!max) return <p className="sp-admin-empty min-h-52">No email activity in the last 7 days.</p>;
  const unit = Math.pow(10, Math.floor(Math.log10(max / 4)));
  const step = Math.max(1, Math.ceil(max / 4 / unit) * unit);
  const total = volume.reduce((sum, row) => sum + row.total, 0);
  const delivered = volume.reduce((sum, row) => sum + row.delivered, 0);
  const selected = active === null ? null : volume[active];
  return (
    <div className="sp-admin-plot">
      <div className="flex items-center gap-x-4 gap-y-1 flex-wrap text-slate-300 text-xs tabular-nums">
        <span><i className="sp-admin-dot bg-blue-400"/>Delivered <b>{(selected?.delivered ?? delivered).toLocaleString("en")}</b></span>
        <span><i className="sp-admin-dot bg-slate-500"/>Total <b>{(selected?.total ?? total).toLocaleString("en")}</b></span>
        <span className="ml-auto text-slate-400">{selected?.day ?? "Last 7 days"} UTC</span>
      </div>
      <div className="sp-admin-bars" role="group" aria-label="Daily email activity">
        {[4,3,2,1,0].map(n => <div key={n} className="sp-admin-gridline" style={{bottom: n * 25 + "%"}}><span>{format.format(n * step)}</span></div>)}
        {volume.map(({day, total, delivered}, i) => (
          <button type="button" key={day} aria-label={day + ", " + delivered + " delivered out of " + total}
            onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}
            onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)}>
            <span className="sp-admin-bar" style={{height: (total / (4 * step)) * 100 + "%"}}>
              <span style={{height: (total ? delivered / total : 0) * 100 + "%"}}/>
            </span>
            <span className="sp-admin-day">{dayName.format(new Date(day))}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
