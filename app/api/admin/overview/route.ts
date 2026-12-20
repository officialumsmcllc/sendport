import { NextResponse } from "next/server";
import { getAdminOverviewData } from "@/lib/data/admin-overview";
import { getCurrentUser } from "@/lib/auth/session";
import { isSuperAdminUser } from "@/lib/auth/admin-guard";

export async function GET() {
  try {
    const session = await getCurrentUser();
    if (!session || !isSuperAdminUser(session.email, session.role)) {
      return NextResponse.json({ error: "Access denied. Administrator privileges required." }, { status: 403 });
    }

    const data = await getAdminOverviewData();
    if (data.unavailable) {
      return NextResponse.json({ error: "Overview unavailable" }, { status: 503 });
    }
    return NextResponse.json(data);
  } catch (err: any) {
    console.error("Admin overview error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
