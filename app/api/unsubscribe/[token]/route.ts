import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

type Context = { params: Promise<{ token: string }> };

export async function GET() {
  return new NextResponse(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Unsubscribe | Sendport</title><main style="font:1.1rem system-ui;max-width:32rem;margin:12vh auto;padding:2rem">
  <h1>Unsubscribe</h1><p>Stop receiving email from this sender?</p>
  <form method="post"><button name="List-Unsubscribe" value="One-Click">Unsubscribe</button></form></main></html>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

export async function POST(req: NextRequest, { params }: Context) {
  const { token } = await params;
  const data = await req.formData().catch(() => null);
  if (!token || data?.get("List-Unsubscribe") !== "One-Click") return new NextResponse("Invalid request", { status: 400 });
  const log = await prisma.emailLog.findFirst({
    where: { OR: [{ unsubscribeToken: token }, { unsubscribeToken: null, openToken: token }] },
    select: { workspaceId: true, to: true },
  });
  // Legacy tokens shared by multiple recipients cannot identify which person clicked.
  if (!log || log.to.includes(",")) return new NextResponse("This link cannot identify a single recipient.", { status: 404 });
  const { workspaceId } = log;
  const email = log.to.trim().toLowerCase();
  await prisma.$transaction([
    prisma.suppression.upsert({
      where: { workspaceId_email: { workspaceId, email } }, update: {},
      create: { workspaceId, email, reason: "UNSUBSCRIBE" },
    }),
    prisma.contact.updateMany({ where: { audience: { workspaceId }, email: { equals: email, mode: "insensitive" } },
      data: { unsubscribed: true } }),
  ]);
  return new NextResponse("You have unsubscribed from this sender.", { headers: { "Cache-Control": "no-store" } });
}
