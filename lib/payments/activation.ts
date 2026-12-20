import { prisma } from "@/lib/db/prisma";
import { sendPlanUpgradeEmail } from "@/lib/email/system-mailer";

export async function activatePaymentOrder(id: string, approvalNotes: string, provider = false) {
  try {
    const grant = await prisma.$transaction(async db => {
      const now = new Date();
      // PostgreSQL rechecks the pending predicate after waiting for a concurrent claimant.
      const claimed = await db.paymentTransaction.updateMany({
        where: { id, status: "PENDING", method: provider ? "CRYPTOMUS" : { not: "CRYPTOMUS" } },
        data: { status: "APPROVED", approvedAt: now, adminNotes: approvalNotes },
      });
      const order = await db.paymentTransaction.findUniqueOrThrow({ where: { id } });
      if (!claimed.count) {
        if (order.status === "APPROVED") return null;
        throw new Error("Order cannot be approved through this channel.");
      }

      const { userId, plan, creditsPurchased, isCreditTopup } = order;
      // Legacy orders can be assigned automatically only when the destination is unambiguous.
      const members = await db.workspaceMember.findMany({
        where: { userId, workspaceId: order.workspaceId ?? undefined },
        select: { workspaceId: true }, take: 2,
      });
      if (members.length !== 1) throw new Error("Review the payment workspace before approval.");
      const { workspaceId } = members[0];
      if (!order.workspaceId) await db.paymentTransaction.update({ where: { id }, data: { workspaceId } });
      await db.$queryRaw`SELECT id FROM "Workspace" WHERE id = ${workspaceId} FOR UPDATE`;
      const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
      const quota = plan === "SCALE_PRO" ? 25000 : plan === "GROWTH" ? 3000 : 0;
      if (isCreditTopup) {
        if (!creditsPurchased || creditsPurchased < 1) throw new Error("Invalid credit purchase.");
        await db.workspace.update({ where: { id: workspaceId }, data: { credits: { increment: creditsPurchased } } });
      } else {
        if (!quota) throw new Error("Unknown paid plan.");
        const start = ws.plan === plan && ws.planExpiresAt && ws.planExpiresAt > now ? ws.planExpiresAt : now;
        const expiresAt = new Date(start.getTime() + 30 * 86400000);
        await db.workspace.update({
          where: { id: workspaceId },
          data: { plan, dailyQuota: quota, planExpiresAt: expiresAt, isPlanExpired: false, noticeKey: null },
        });
        const data = { userId, plan, dailyLimit: quota, status: "ACTIVE", amount: order.amount, currency: order.currency, expiresAt };
        const legacy = await db.subscription.findMany({ where: { userId, workspaceId: null }, take: 2 });
        if (legacy.length === 1 && await db.workspaceMember.count({ where: { userId } }) === 1 &&
            !await db.subscription.findUnique({ where: { workspaceId } })) {
          await db.subscription.update({ where: { id: legacy[0].id }, data: { ...data, workspaceId } });
        } else {
          await db.subscription.upsert({ where: { workspaceId }, update: data, create: { ...data, workspaceId } });
        }
      }
      await db.auditLog.create({ data: { userId, action: "PAYMENT_APPROVED",
        details: JSON.stringify({ transactionId: id, workspaceId, plan, creditsPurchased, source: provider ? "CRYPTOMUS" : "ADMIN" }) } });
      return { userId, plan, quota, isCreditTopup };
    });

    if (grant && !grant.isCreditTopup) {
      try {
        const user = await prisma.user.findUniqueOrThrow({ where: { id: grant.userId }, select: { email: true, name: true } });
        await sendPlanUpgradeEmail(user, grant.plan, grant.quota);
      } catch { console.warn("Failed to notify user about approved order", id); }
    }
    return { success: true };
  } catch (err) {
    console.error("Payment fulfillment rolled back", id, err);
    return { success: false, error: "Could not apply this payment. Review the pending order." };
  }
}
