import { PrismaClient } from "@prisma/client";

const url = process.env.RENDER_DATABASE_URL;
if (!url) throw new Error("Missing RENDER_DATABASE_URL");
const db = new PrismaClient({
  datasources: {
    db: {
      url,
    },
  },
});

async function main() {
  const expiryDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  // Update Muhammad Umar Mumtaz's Workspace
  await db.workspace.update({
    where: { id: "cmuwm7e3n0003l62ba5i2emot" },
    data: {
      planExpiresAt: expiryDate,
      isPlanExpired: false,
    },
  });

  // Update younes's Workspace
  await db.workspace.update({
    where: { id: "cmvcu73z60004kt2a9lrane2f" },
    data: {
      planExpiresAt: expiryDate,
      isPlanExpired: false,
    },
  });

  // Update active subscriptions
  await db.subscription.updateMany({
    where: { status: "ACTIVE", expiresAt: null },
    data: { expiresAt: expiryDate },
  });

  console.log("Successfully set 30-day planExpiresAt for active workspaces!");
}

main().catch(console.error).finally(() => db.$disconnect());
