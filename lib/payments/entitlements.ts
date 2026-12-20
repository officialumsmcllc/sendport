import type { Prisma } from "@prisma/client";

export function effectiveWorkspace<T extends { plan: string; planExpiresAt?: Date | null; isPlanExpired?: boolean; quotaResetAt?: Date; usedToday: number; dailyQuota: number }>(ws: T, now = new Date()): T {
  const midnight = new Date(now);
  midnight.setUTCHours(0, 0, 0, 0);
  const expired = ws.planExpiresAt ? ws.planExpiresAt <= now : ws.isPlanExpired;
  return { ...ws, usedToday: !ws.quotaResetAt || ws.quotaResetAt < midnight ? 0 : ws.usedToday,
    ...(expired ? { isPlanExpired: true, dailyQuota: 100 } : {}) };
}

export function newOverage(used: number, count: number, limit: number) {
  return Math.max(0, count - Math.max(0, limit - used));
}

export class QuotaError extends Error {}

// Called inside the transaction that inserts the individual delivery records.
export async function reserve(db: Prisma.TransactionClient, id: string, count: number) {
  await db.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${id} FOR UPDATE`;
  const now = new Date();
  const ws = effectiveWorkspace(await db.workspace.findUniqueOrThrow({ where: { id } }), now);
  const credits = newOverage(ws.usedToday, count, ws.dailyQuota);
  if (credits > ws.credits) throw new QuotaError("Daily quota and available credits are insufficient.");
  await db.workspace.update({ where: { id }, data: {
    usedToday: ws.usedToday + count, quotaResetAt: now, credits: { decrement: credits },
  } });
  return ws.isPlanExpired ? "STARTER" : ws.plan;
}
