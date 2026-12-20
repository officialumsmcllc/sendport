import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { verifyCryptomusWebhookSignature, getCryptomusCredentials } from "@/lib/payments/cryptomus";
import { activatePaymentOrder } from "@/lib/payments/activation";

export async function POST(req: NextRequest) {
  const { apiKey, merchantId, isActive } = await getCryptomusCredentials();
  const reject = (status: number) => NextResponse.json({ error: "Payment confirmation unavailable or invalid." }, { status });
  if (!apiKey || !merchantId || !isActive) return reject(503);
  const raw = await req.text();
  if (!verifyCryptomusWebhookSignature(raw, req.headers.get("sign") || "", apiKey)) return reject(401);

  let event;
  try { event = JSON.parse(raw); } catch { return reject(400); }
  if (typeof event?.order_id !== "string" || !event.order_id || typeof event.uuid !== "string" ||
      !event.uuid || event.uuid.startsWith("mock_")) return reject(400);
  const order = await prisma.paymentTransaction.findUnique({ where: { id: event.order_id } });
  // amount and currency describe the invoice. payment_amount may be denominated in crypto.
  if (!order || order.method !== "CRYPTOMUS" || order.referenceId !== event.uuid ||
      event.currency !== order.currency || !["number", "string"].includes(typeof event.amount) ||
      !/^\d+(?:\.\d+)?$/.test(String(event.amount)) || Number(event.amount) !== order.amount) return reject(409);

  if (event.status === "paid" || event.status === "paid_over") {
    if (event.is_final !== true) return reject(409);
    const result = await activatePaymentOrder(order.id, "Cryptomus confirmed invoice " + event.uuid, true);
    if (!result.success) return reject(500);
  } else if (event.is_final === true && ["cancel", "system_fail", "fail", "wrong_amount"].includes(event.status)) {
    await prisma.paymentTransaction.updateMany({
      where: { id: order.id, status: "PENDING" },
      data: { status: "REJECTED", adminNotes: "Cryptomus " + event.status },
    });
  }
  return NextResponse.json({ status: "ok" });
}
