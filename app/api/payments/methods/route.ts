import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";

export async function GET(req: NextRequest) {
  try {

    let methods = await prisma.paymentMethodConfig.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        code: true,
        name: true,
        accountTitle: true,
        accountNumber: true,
        instructions: true,
        qrCodeUrl: true,
        currency: true,
      },
    });

    // Only active manual methods are returned (if none active, customer checkout only routes via Cryptomus)
    return NextResponse.json({ methods: methods || [] });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
