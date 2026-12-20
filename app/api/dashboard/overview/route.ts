import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth/workspace-auth";
import { getDashboardOverviewData } from "@/lib/data/dashboard-overview";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const data = await getDashboardOverviewData(auth.workspace.id, auth.user);
  if (data.unavailable) return NextResponse.json({ error: "Workspace unavailable" }, { status: 503 });
  return NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
}
