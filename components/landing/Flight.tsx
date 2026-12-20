import { useState } from "react";
import { Pause, Play } from "lucide-react";

/** Original folded paper mark and delivery trails. */
export function Flight() {
  const [paused, setPaused] = useState(false);
  return <div className="sp-sky" data-paused={paused}>
  <svg viewBox="0 0 660 510" className="sp-flight" aria-hidden="true" fill="none">
    <defs>
      <linearGradient id="sp-edge" x1="0" y1="1" x2="1" y2="0">
        <stop stopColor="#0743ec"/><stop offset=".52" stopColor="#327dff"/><stop offset="1" stopColor="#b6f4ff"/>
      </linearGradient>
      <linearGradient id="sp-wing" x1="0" y1="1" x2="1" y2="0">
        <stop stopColor="#112abc"/><stop offset=".39" stopColor="#194eff"/><stop offset=".78" stopColor="#63b5ff"/><stop offset="1" stopColor="#e7fbff"/>
      </linearGradient>
      <linearGradient id="sp-fold" x1=".1" y1="1" x2=".75" y2="0">
        <stop stopColor="#408dff"/><stop offset=".42" stopColor="#0228ac"/><stop offset="1" stopColor="#021846"/>
      </linearGradient>
      <linearGradient id="sp-trail"><stop stopColor="#1941ec" stopOpacity="0"/><stop offset=".5" stopColor="#2960ff"/><stop offset="1" stopColor="#9df4ff"/></linearGradient>
      <radialGradient id="sp-air"><stop stopColor="#154bff" stopOpacity=".5"/><stop offset="1" stopColor="#001957" stopOpacity="0"/></radialGradient>
      <filter id="sp-blur" x="-90%" y="-90%" width="280%" height="280%"><feGaussianBlur stdDeviation="8"/></filter>
      <pattern id="sp-dots" width="27" height="27" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#75a3ff" opacity=".27"/></pattern>
    </defs>
    <ellipse cx="360" cy="261" rx="360" ry="250" fill="url(#sp-air)"/>
    <path d="M80 48H649V452H80Z" fill="url(#sp-dots)"/>
    <g className="sp-jet">
    <g stroke="url(#sp-trail)">
      {Array.from({length:18},(_,i)=><path key={i} d={`M -120 ${440+i*7} C 76 ${327+i*14} 106 ${495-i*3} 340 ${242+i*2}`} opacity={.1+i*.018}/>)}
      <path d="M-120 510C70 360 115 501 343 251" strokeWidth="14" filter="url(#sp-blur)"/>
      <path d="M-120 510C70 360 115 501 343 251" strokeWidth="2"/>
      <path className="sp-pulse" pathLength="100" d="M-120 510C70 360 115 501 343 251" stroke="#cdf7ff" strokeWidth="3" strokeLinecap="round"/>
      <path className="sp-pulse sp-second" pathLength="100" d="M-60 388Q113 432 281 224" stroke="#79baff" strokeWidth="2" strokeLinecap="round"/>
      <path d="M-60 388Q113 432 281 224M280 469L477 297M84 218L302 128" strokeDasharray="5 9" opacity=".65"/>
    </g>
    <g className="sp-plane" strokeLinejoin="round">
      <path d="M128 210L568 66L394 380L279 276L224 337L213 248Z" stroke="#2672ff" strokeWidth="14" filter="url(#sp-blur)" opacity=".6"/>
      <path d="M128 210L568 66L214 250Z" fill="url(#sp-edge)" stroke="#8cceff"/>
      <path d="M214 250L568 66L224 337Z" fill="url(#sp-fold)" stroke="#589dff"/>
      <path d="M224 337L264 262L568 66Z" fill="#0b2da1" stroke="#60a5ff"/>
      <path d="M264 262L568 66L394 380Z" fill="url(#sp-wing)" stroke="#91d1ff"/>
      <path d="M264 262L568 66L394 380L393 374L562 72Z" fill="#c8f3ff"/>
      <path d="M128 210L568 66L214 250M264 262L568 66" stroke="#c4eeff" strokeWidth="1.6"/>
    </g>
    </g>
    {[[112,318],[454,404],[185,125],[601,175],[348,63],[514,301],[247,455]].map(([x,y],i)=><g className="sp-star" key={x} style={{animationDelay: -i*.63+"s"}} transform={`translate(${x} ${y})`}><circle r="8" fill="#368bff" filter="url(#sp-blur)"/><path d="M-5 0H5M0 -5V5" stroke="#a7dbff"/></g>)}
  </svg>
  <button type="button" className="sp-motion" aria-label={paused ? "Play animation" : "Pause animation"} onClick={()=>setPaused(!paused)}>
    {paused ? <Play size={15}/> : <Pause size={15}/>}
  </button>
  </div>;
}
