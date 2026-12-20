import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isSuperAdminUser } from "@/lib/auth/admin-guard";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || !isSuperAdminUser(session.email, session.role)) {
      return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
    }

    const server = new URL(process.env.MTA_SERVER_URL || "https://mail.getsendport.com");
    if (server.protocol !== "https:" || server.username || server.password) {
      throw new Error("Health checks require an HTTPS mail server.");
    }
    const start = Date.now();
    const res = await fetch(new URL("/health", server.origin), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    const online = res.ok && (await res.json()).status === "healthy";
    return NextResponse.json({
      hostname: server.hostname,
      online,
      status: online ? "OPERATIONAL" : "UNHEALTHY",
      latencyMs: Date.now() - start,
      message: online ? "Mail service responded." : "Mail service reported a problem.",
    });
  } catch {
    return NextResponse.json({
      online: false,
      status: "UNKNOWN",
      latencyMs: null,
      message: "Could not verify the mail service. Check the server and configuration.",
    }, { status: 503 });
  }
}
