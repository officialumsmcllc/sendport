import { prisma } from "@/lib/db/prisma";
import { sendPlanExpiryWarningEmail, sendSubscriptionExpiredEmail } from "@/lib/email/system-mailer";

export async function processExpirations(now = new Date()) {
  const workspaces = await prisma.workspace.findMany({
    where: { plan: { in: ["GROWTH", "SCALE_PRO"] }, planExpiresAt: { lte: new Date(+now + 3 * 86400000) } },
    select: { id: true, plan: true, planExpiresAt: true, noticeKey: true,
      members: { where: { role: "OWNER" }, orderBy: { createdAt: "asc" }, take: 1,
        select: { user: { select: { name: true, email: true } } } } },
  });
  let sent = 0, failed = 0;
  for (const ws of workspaces) {
    if (!ws.planExpiresAt) continue;
    const days = Math.max(0, Math.ceil((+ws.planExpiresAt - +now) / 86400000));
    const key = ws.planExpiresAt.toISOString() + "/" + days;
    if (ws.noticeKey === key) continue;
    const match = { id: ws.id, plan: ws.plan, planExpiresAt: ws.planExpiresAt };
    const claimed = await prisma.$transaction(async db => {
      const result = await db.workspace.updateMany({ where: { ...match, noticeKey: ws.noticeKey },
        data: { noticeKey: key, ...(days === 0 ? { isPlanExpired: true } : {}) } });
      if (!days && result.count) await db.subscription.updateMany({
        where: { workspaceId: ws.id, expiresAt: { lte: now }, status: "ACTIVE" }, data: { status: "EXPIRED" },
      });
      return result.count;
    });
    if (!claimed) continue;
    const owner = ws.members[0]?.user;
    try {
      const ok = owner && (days ? await sendPlanExpiryWarningEmail(owner, ws.plan, days)
        : await sendSubscriptionExpiredEmail(owner, ws.plan));
      if (!ok) throw new Error("Notice was not accepted");
      sent++;
    } catch {
      failed++;
      await prisma.workspace.updateMany({ where: { ...match, noticeKey: key }, data: { noticeKey: ws.noticeKey } });
    }
  }
  return { processed: workspaces.length, sent, failed };
}
