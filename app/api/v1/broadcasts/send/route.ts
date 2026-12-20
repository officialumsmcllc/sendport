import { enqueue } from "@/lib/email/dispatcher";
import { QuotaError } from "@/lib/payments/entitlements";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { getAuthContext } from "@/lib/auth/workspace-auth";


export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    if (!auth) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }


    const history = await prisma.broadcastBlast.findMany({
      where: { workspaceId: auth.workspace.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    });

    return NextResponse.json({ history });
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


    const body = await req.json();
    const { audienceId, subject, fromName, fromEmail, htmlContent, replyTo } = body;

    if (!audienceId || !subject || !fromEmail || !htmlContent) {
      return NextResponse.json(
        { error: "Audience, Subject, Sender Email, and HTML Content are required." },
        { status: 422 }
      );
    }

    const requestKey = req.headers.get("Idempotency-Key")?.trim() || crypto.randomUUID();
    if (requestKey.length > 150) return NextResponse.json({ error: "Invalid request key." }, { status: 400 });
    const { blast } = await enqueue({
      workspaceId: auth.workspace.id, from: fromName ? fromName + " <" + fromEmail + ">" : fromEmail,
      to: [], subject, html: htmlContent, replyTo,
    }, { audienceId, fromName, fromEmail, requestKey });
    return NextResponse.json({
      success: true, message: "Broadcast accepted. Track delivery progress in the campaign history.",
      blastId: blast!.id, totalRecipients: blast!.totalRecipients, sentCount: blast!.sentCount,
      failedCount: blast!.failedCount, status: blast!.status,
    }, { status: 202 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Broadcast failed." },
      { status: err instanceof QuotaError ? 429 : 422 });
  }
}
