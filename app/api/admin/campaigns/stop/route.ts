import { Prisma } from "@prisma/client";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getCurrentUser } from "@/lib/auth/session";
import { isSuperAdminUser } from "@/lib/auth/admin-guard";

export async function POST(req: NextRequest) {
  try {
    const session = await getCurrentUser();
    if (!session || !isSuperAdminUser(session.email, session.role)) {
      return NextResponse.json(
        { error: "Access denied. Administrator privileges required." },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const { blastId } = body;

    if (!blastId) {
      return NextResponse.json({ error: "Campaign Blast ID is required." }, { status: 400 });
    }

    const updated = await prisma.$transaction(async db => {
      const b = await db.broadcastBlast.update({ where: { id: blastId, status: "SENDING" }, data: { status: "STOPPED" } });
      await db.emailLog.updateMany({
        where: { campaignId: blastId, status: "QUEUED" },
        data: { status: "CANCELLED", nextAttemptAt: null, deliveryData: Prisma.DbNull },
      });
      return b;
    });
    return NextResponse.json({ success: true, message: "Remaining campaign deliveries cancelled.", status: updated.status });
  } catch {
    return NextResponse.json({ error: "Campaign is not active." }, { status: 409 });
  }
}
