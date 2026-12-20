import { Prisma } from "@prisma/client";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getAuthContext } from "@/lib/auth/workspace-auth";


export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const domainFilter = searchParams.get("domain") || "";

    const where: any = {
      workspaceId: auth.workspace.id,
      status: "FAILED", campaignId: null, deliveryData: { not: Prisma.DbNull },
    };

    if (domainFilter) {
      where.to = { contains: domainFilter, mode: "insensitive" };
    }

    const failedEmails = await prisma.emailLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        to: true,
        from: true,
        subject: true,
        status: true,
        bounceType: true,
        bounceReason: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      count: failedEmails.length,
      emails: failedEmails,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { emailId, allBounced, filterDomain } = body;

    if (!emailId && !allBounced) return NextResponse.json({ error: "Select failed messages." }, { status: 400 });
    const retryable = await prisma.emailLog.findMany({
      where: { workspaceId: auth.workspace.id, status: "FAILED", campaignId: null,
        deliveryData: { not: Prisma.DbNull }, ...(emailId ? { OR: [{ id: emailId }, { messageId: emailId }] } : {}),
        ...(filterDomain ? { from: { contains: filterDomain, mode: "insensitive" as const } } : {}) },
      select: { id: true }, take: 30, orderBy: { createdAt: "desc" },
    });
    const jobs = await prisma.emailLog.updateMany({
      where: { id: { in: retryable.map(j => j.id) }, status: "FAILED" },
      data: { status: "QUEUED", attempts: 0, nextAttemptAt: new Date(), bounceReason: null },
    });
    return NextResponse.json({ success: true, retriedCount: jobs.count, queuedCount: jobs.count,
      deliveredCount: 0, failedCount: 0, message: jobs.count + " messages queued for retry." }, { status: 202 });
  } catch {
    return NextResponse.json({ error: "Unable to schedule retries." }, { status: 500 });
  }
}
