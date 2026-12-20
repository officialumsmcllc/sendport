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

    const body = await req.json();
    const { blastId } = body;

    if (!blastId) {
      return NextResponse.json(
        { error: "Campaign Blast ID is required." },
        { status: 400 }
      );
    }

    const count = await prisma.$transaction(async db => {
      await db.$queryRaw`SELECT id FROM "BroadcastBlast" WHERE id = ${blastId} FOR UPDATE`;
      const b = await db.broadcastBlast.findUniqueOrThrow({ where: { id: blastId } });
      if (b.status === "SENDING" || b.status === "STOPPED" || b.status === "CANCELLED") return 0;
      const result = await db.emailLog.updateMany({
        where: { campaignId: blastId, status: "FAILED", deliveryData: { not: Prisma.DbNull } },
        data: { status: "QUEUED", attempts: 0, nextAttemptAt: new Date(), bounceReason: null },
      });
      if (result.count) await db.broadcastBlast.update({ where: { id: blastId },
        data: { status: "SENDING", failedCount: { decrement: result.count } } });
      return result.count;
    });
    return NextResponse.json({ success: true, message: count + " failed deliveries queued for retry.", blastId, totalRecipients: count });
  } catch {
    return NextResponse.json({ error: "Could not retry campaign." }, { status: 409 });
  }
}
