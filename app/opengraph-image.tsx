import { ImageResponse } from "next/og";

export const dynamic = "force-static";
export const alt = "GetSendport — Email delivery for developers";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    <div style={{
      display: "flex", flexDirection: "column", justifyContent: "space-between",
      width: "100%", height: "100%", padding: 72, color: "white",
      background: "linear-gradient(120deg,#060910,#10295f)",
    }}>
      <div style={{ display: "flex", fontSize: 38, color: "#85baff" }}>GetSendport</div>
      <div style={{ display: "flex", fontSize: 94, fontWeight: 700, letterSpacing: "-3px", lineHeight: 1.06, maxWidth: 860 }}>
        Email delivery for developers.
      </div>
      <div style={{ display: "flex", fontSize: 30, color: "#b8c7de" }}>REST API · SMTP · Webhooks</div>
    </div>,
    size
  );
}
