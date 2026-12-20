import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isSuperAdminUser } from "@/lib/auth/admin-guard";
import { mtaConfig } from "@/lib/email/mta";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || !isSuperAdminUser(session.email, session.role)) {
      return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
    }

    const { mtaServerUrl } = mtaConfig();
    const start = Date.now();
    const res = await fetch(mtaServerUrl + "/health", {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    const online = res.ok && (await res.json()).status === "healthy";
    return NextResponse.json({
      hostname: new URL(mtaServerUrl).hostname,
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
