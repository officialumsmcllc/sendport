import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isSuperAdminUser } from "@/lib/auth/admin-guard";
import { logSecurityAudit } from "@/lib/security/audit";
import { getSetting, setManySettings } from "@/lib/settings/system-settings";

// Global system config in memory / state cache
let systemConfig = {
  maintenanceMode: false,
  globalRateLimitPerSec: 250,
  maxAttachmentSizeMB: 25,
  inboundProcessing: true,
  strictDkimEnforcement: true,
  autoIpWarmup: true,
  broadcastNotice: "Welcome to Sendport High-Throughput Email Infrastructure v2.4",
  broadcastLevel: "INFO", // INFO, WARNING, CRITICAL
  broadcastActive: true,
};

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || !isSuperAdminUser(session.email, session.role)) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    // No relay telemetry source is configured. Do not report sample hosts as live.
    const relays: unknown[] = [];

    const dbRateLimit = await getSetting("global_rate_limit_per_sec", String(systemConfig.globalRateLimitPerSec));
    const dbMaintenance = await getSetting("maintenance_mode", String(systemConfig.maintenanceMode));
    const dbStrictDkim = await getSetting("strict_dkim_enforcement", String(systemConfig.strictDkimEnforcement));
    const dbInbound = await getSetting("inbound_processing", String(systemConfig.inboundProcessing));

    const activeConfig = {
      ...systemConfig,
      globalRateLimitPerSec: Number(dbRateLimit) || 250,
      maintenanceMode: dbMaintenance === "true",
      strictDkimEnforcement: dbStrictDkim !== "false",
      inboundProcessing: dbInbound !== "false",
    };

    return NextResponse.json({
      success: true,
      config: activeConfig,
      relays,
      uptimeSeconds: process.uptime(),
      nodeVersion: process.version,
      memoryUsage: process.memoryUsage(),
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session || !isSuperAdminUser(session.email, session.role)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }

    const body = await req.json();
    systemConfig = {
      ...systemConfig,
      ...body,
    };

    // Auto-save to PostgreSQL database
    await setManySettings({
      global_rate_limit_per_sec: String(body.globalRateLimitPerSec || 250),
      maintenance_mode: String(body.maintenanceMode || false),
      strict_dkim_enforcement: String(body.strictDkimEnforcement ?? true),
      inbound_processing: String(body.inboundProcessing ?? true),
    }, "SYSTEM");

    logSecurityAudit("ADMIN_SYSTEM_CONFIG_UPDATED", session.userId, {
      updatedFields: Object.keys(body),
    });

    return NextResponse.json({
      success: true,
      message: "System configuration updated successfully.",
      config: systemConfig,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
