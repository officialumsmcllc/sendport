import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { isSuperAdminUser } from "@/lib/auth/admin-guard";

// Navigation only needs to distinguish guests, customers and admins.
export async function GET(request: NextRequest) {
  const session = await getCurrentUser(request);
  return NextResponse.json({
    authenticated: !!session,
    user: session ? { admin: isSuperAdminUser(session.email, session.role) } : null,
  }, { headers: { "Cache-Control": "private, no-store" } });
}
