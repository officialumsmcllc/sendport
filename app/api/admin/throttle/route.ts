import { mtaConfig } from "@/lib/email/mta";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isSuperAdminUser } from "@/lib/auth/admin-guard";

/**
 * GET /api/admin/throttle
 * Returns real-time telemetry from the MTA Adaptive Speed Throttle Governor:
 * - Active MX hosts (Google, Microsoft, Yahoo)
 * - Circuit breaker states (HEALTHY, THROTTLED, CIRCUIT_BROKEN)
 * - Current concurrency and inter-message delay (ms)
 * - Cooldown timers remaining
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session || !isSuperAdminUser(session.email, session.role)) {
      return NextResponse.json(
        { error: "Access denied. Administrator privileges required." },
        { status: 403 }
      );
    }


    try {
      const { mtaServerUrl, mtaSecretKey } = mtaConfig();
      const res = await fetch(`${mtaServerUrl}/v1/throttle-status`, {
        redirect: "error",
        headers: { "X-MTA-Key": mtaSecretKey },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });

      if (res.ok) {
        const data = await res.json();
        return NextResponse.json({
          status: "online",
          mtaUrl: mtaServerUrl,
          ...data,
        });
      }
    } catch { /* Return real availability below. */ }
    return NextResponse.json({ status: "offline", hosts: [] }, { status: 503 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
