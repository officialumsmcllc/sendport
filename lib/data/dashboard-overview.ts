import { prisma } from "@/lib/db/prisma";

export interface DashboardInitialData {
  workspaceId?: string;
  activity: { day: string; total: number; delivered: number; bounced: number }[];
  unavailable?: boolean;
  user: {
    id: string;
    email: string;
    name?: string | null;
    role: string;
  };
  domains: Array<{
    id: string;
    name: string;
    status: string;
    verifiedAt: Date | null;
  }>;
  apiKeysCount: number;
  stats: {
    sent: number;
    delivered: number;
    deliveredRate: string;
    opened: number;
    openRate: string;
    clicked: number;
    clickRate: string;
    bounced: number;
    bounceRate: string;
    quotaToday: number;
    quotaTotal: number;
    plan: string;
  };
  recentEmails: Array<{
    id: string;
    to: string;
    from: string;
    subject: string;
    status: string;
    time: string;
    date: string;
    dkim: boolean;
    domain: string;
    domainId?: string | null;
  }>;
}

export function defaultDashboardData(
  user: { id: string; email: string; name?: string | null; role: string }
): DashboardInitialData {
  return {
    user,
    unavailable: true,
    activity: [],
    domains: [],
    apiKeysCount: 0,
    stats: {
      sent: 0,
      delivered: 0,
      deliveredRate: "0%",
      opened: 0,
      openRate: "0%",
      clicked: 0,
      clickRate: "0%",
      bounced: 0,
      bounceRate: "0%",
      quotaToday: 0,
      quotaTotal: 100,
      plan: "STARTER",
    },
    recentEmails: [],
  };
}

/**
 * Direct Server-Side Data Fetcher for User Dashboard Overview.
 * Runs inside Next.js Server Components with crash-proof fallback.
 */
export async function getDashboardOverviewData(
  workspaceId: string,
  user: { id: string; email: string; name?: string | null; role: string }
): Promise<DashboardInitialData> {
  try {
    const logWhere = { workspaceId, domain: { workspaceId, status: "VERIFIED" } };
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const today = new Date(start);
    start.setUTCDate(start.getUTCDate() - 29);

    const [workspace, domains, apiKeysCount, total, delivered, opened, clicked, bounced, todayCount, logs, daily] =
      await Promise.all([
        prisma.workspace.findUnique({
          where: { id: workspaceId },
          select: { dailyQuota: true, usedToday: true, plan: true },
        }),
        prisma.domain.findMany({
          where: { workspaceId },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            name: true,
            status: true,
            verifiedAt: true,
          },
        }),
        prisma.apiKey.count({
          where: { workspaceId },
        }),
        prisma.emailLog.count({ where: logWhere }),
        prisma.emailLog.count({ where: { ...logWhere, status: "DELIVERED" } }),
        prisma.emailLog.count({ where: { ...logWhere, status: "OPENED" } }),
        prisma.emailLog.count({ where: { ...logWhere, status: "CLICKED" } }),
        prisma.emailLog.count({ where: { ...logWhere, status: "BOUNCED" } }),
        // Match the account-wide daily quota displayed by /api/auth/me.
        prisma.emailLog.count({ where: {
          createdAt: { gte: today },
          OR: [{ workspaceId }, { workspace: { members: { some: { userId: user.id } } } }],
        } }),
        prisma.emailLog.findMany({
          where: logWhere,
          take: 50,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            to: true,
            from: true,
            subject: true,
            status: true,
            createdAt: true,
            dkimSigned: true,
            domainId: true,
            domain: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
          },
        }),
        prisma.$queryRaw<DashboardInitialData["activity"]>`
          SELECT to_char(e."createdAt", 'YYYY-MM-DD') AS day,
                 count(*)::int AS total,
                 (count(*) FILTER (WHERE e.status IN ('DELIVERED','OPENED','CLICKED')))::int AS delivered,
                 (count(*) FILTER (WHERE e.status = 'BOUNCED'))::int AS bounced
          FROM "EmailLog" e JOIN "Domain" d ON d.id = e."domainId"
          WHERE e."workspaceId" = ${workspaceId} AND d."workspaceId" = ${workspaceId}
            AND d.status = 'VERIFIED' AND e."createdAt" >= ${start}
          GROUP BY 1
        `,
      ]);

    if (!workspace) return defaultDashboardData(user);
    const activity = Array.from({ length: 30 }, (_, index) => {
      const day = new Date(start.getTime() + index * 86400000).toISOString().slice(0, 10);
      return daily.find(row => row.day === day) ?? { day, total: 0, delivered: 0, bounced: 0 };
    });

    const recentEmails = (logs || []).map((l: any) => ({
      id: l.id,
      to: l.to,
      from: l.from,
      subject: l.subject,
      status: l.status,
      time: new Date(l.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      date: new Date(l.createdAt).toLocaleDateString([], { month: "short", day: "numeric" }),
      dkim: l.dkimSigned,
      domain: l.domain?.name || (l.from?.includes("@") ? l.from.split("@")[1]?.replace(/[<>]/g, "").trim() : "unknown") || "unknown",
      domainId: l.domainId,
    }));

    const totalDelivered = delivered + opened + clicked;
    const totalOpened = opened + clicked;

    const stats = {
      sent: total,
      delivered: totalDelivered,
      deliveredRate: total > 0 ? `${Math.round((totalDelivered / total) * 100)}%` : "0%",
      opened: totalOpened,
      openRate: total > 0 ? `${Math.round((totalOpened / total) * 100)}%` : "0%",
      clicked,
      clickRate: total > 0 ? `${Math.round((clicked / total) * 100)}%` : "0%",
      bounced,
      bounceRate: total > 0 ? `${Math.round((bounced / total) * 100)}%` : "0%",
      quotaToday: todayCount,
      quotaTotal: workspace.dailyQuota,
      plan: workspace?.plan || "STARTER",
    };

    return {
      workspaceId,
      activity,
      user,
      domains: domains || [],
      apiKeysCount,
      stats,
      recentEmails,
    };
  } catch (err) {
    console.error("[CRITICAL] getDashboardOverviewData failed, returning fallback:", err);
    return defaultDashboardData(user);
  }
}
