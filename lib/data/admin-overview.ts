import { prisma } from "@/lib/db/prisma";

export interface AdminInitialData {
  metrics: {
    totalUsers: number;
    totalWorkspaces: number;
    planCounts: Record<string, number>;
    revenueUsd: number;
    revenuePkr: number;
    pendingPaymentsCount: number;
    totalEmails: number;
    todayEmails: number;
    deliveryRate: string;
    bounceRate: string;
    totalDomains: number;
    verifiedDomains: number;
    totalContacts: number;
    totalAudiences: number;
    totalBroadcasts: number;
    totalTemplates: number;
  };
  volume: { day: string; total: number; delivered: number }[];
  unavailable?: boolean;
  recentSignups: any[];
  recentAuditLogs: any[];
  recentTemplates: any[];
  systemHealth: {
    api: string;
    smtp: string;
    database: string;
    dkim: string;
  };
}

export const defaultAdminData: AdminInitialData = {
  metrics: {
    totalUsers: 0,
    totalWorkspaces: 0,
    planCounts: { STARTER: 0, GROWTH: 0, SCALE_PRO: 0 },
    revenueUsd: 0,
    revenuePkr: 0,
    pendingPaymentsCount: 0,
    totalEmails: 0,
    todayEmails: 0,
    deliveryRate: "—",
    bounceRate: "—",
    totalDomains: 0,
    verifiedDomains: 0,
    totalContacts: 0,
    totalAudiences: 0,
    totalBroadcasts: 0,
    totalTemplates: 0,
  },
  volume: [],
  unavailable: true,
  recentSignups: [],
  recentAuditLogs: [],
  recentTemplates: [],
  systemHealth: {
    api: "UNKNOWN",
    smtp: "UNKNOWN",
    database: "UNKNOWN",
    dkim: "UNKNOWN",
  },
};

/**
 * Direct Server-Side Data Fetcher for Admin Overview (Mission Control).
 * Resilient against database connection pool exhaustion and cold starts.
 */
export async function getAdminOverviewData(): Promise<AdminInitialData> {
  try {
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const weekStart = new Date(startOfToday.getTime() - 6 * 86400000);

    // Batch 1: User, workspace, and transaction metrics (max 5 queries)
    const [
      totalUsers,
      totalWorkspaces,
      workspacesByPlan,
      approvedTransactions,
      pendingPaymentsCount,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.workspace.count(),
      prisma.workspace.groupBy({
        by: ["plan"],
        _count: { id: true },
      }),
      prisma.paymentTransaction.findMany({
        where: { status: "APPROVED" },
        select: { amount: true, currency: true },
      }),
      prisma.paymentTransaction.count({
        where: { status: "PENDING" },
      }),
    ]);

    // Batch 2: Email and domain metrics (max 6 queries)
    const [
      totalEmails,
      deliveredEmails,
      bouncedEmails,
      dailyCounts,
      totalDomains,
      verifiedDomains,
    ] = await Promise.all([
      prisma.emailLog.count(),
      prisma.emailLog.count({ where: { status: { in: ["DELIVERED", "OPENED", "CLICKED"] } } }),
      prisma.emailLog.count({ where: { status: "BOUNCED" } }),
      prisma.$queryRaw<{ day: string; total: number; delivered: number }[]>`
        SELECT to_char("createdAt", 'YYYY-MM-DD') AS day,
               count(*)::int AS total,
               (count(*) FILTER (WHERE status IN ('DELIVERED', 'OPENED', 'CLICKED')))::int AS delivered
        FROM "EmailLog"
        WHERE "createdAt" >= ${weekStart}
        GROUP BY 1
      `,
      prisma.domain.count(),
      prisma.domain.count({ where: { status: "VERIFIED" } }),
    ]);

    // Batch 3: Audience, templates, broadcasts & recent logs (max 7 queries)
    const [
      totalContacts,
      totalAudiences,
      totalBroadcasts,
      totalTemplates,
      recentSignups,
      recentAuditLogs,
      recentTemplates,
    ] = await Promise.all([
      prisma.contact.count(),
      prisma.audience.count(),
      prisma.broadcastBlast.count(),
      prisma.emailTemplate.count(),
      prisma.user.findMany({
        take: 6,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
          workspaces: {
            take: 1,
            select: {
              workspace: {
                select: {
                  plan: true,
                  planExpiresAt: true,
                  isPlanExpired: true,
                },
              },
            },
          },
        },
      }),
      prisma.auditLog.findMany({
        take: 8,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: { email: true, name: true },
          },
        },
      }),
      prisma.emailTemplate.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        include: {
          workspace: {
            select: {
              id: true,
              name: true,
              members: {
                take: 1,
                include: { user: { select: { email: true } } },
              },
            },
          },
        },
      }),
    ]);

    // Calculate revenue safely
    let totalUsdRevenue = 0;
    let totalPkrRevenue = 0;
    for (const tx of approvedTransactions) {
      if (tx.currency === "PKR") {
        totalPkrRevenue += tx.amount;
        totalUsdRevenue += tx.amount / 280;
      } else {
        totalUsdRevenue += tx.amount;
        totalPkrRevenue += tx.amount * 280;
      }
    }

    const planCounts: Record<string, number> = { STARTER: 0, GROWTH: 0, SCALE_PRO: 0 };
    for (const group of workspacesByPlan) {
      planCounts[group.plan] = group._count?.id ?? 0;
    }

    const volume = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(weekStart.getTime() + i * 86400000).toISOString().slice(0, 10);
      return dailyCounts.find(row => row.day === day) ?? { day, total: 0, delivered: 0 };
    });
    const rate = (count: number) => totalEmails ? ((count / totalEmails) * 100).toFixed(1) + "%" : "—";

    return {
      volume,
      metrics: {
        totalUsers,
        totalWorkspaces,
        planCounts,
        revenueUsd: Math.round(totalUsdRevenue),
        revenuePkr: Math.round(totalPkrRevenue),
        pendingPaymentsCount,
        totalEmails,
        todayEmails: volume[6].total,
        deliveryRate: rate(deliveredEmails),
        bounceRate: rate(bouncedEmails),
        totalDomains,
        verifiedDomains,
        totalContacts,
        totalAudiences,
        totalBroadcasts,
        totalTemplates,
      },
      recentSignups,
      recentAuditLogs,
      recentTemplates,
      systemHealth: {
        api: "OPERATIONAL",
        smtp: "UNKNOWN",
        database: "CONNECTED",
        dkim: "UNKNOWN",
      },
    };
  } catch (err) {
    console.error("[CRITICAL] getAdminOverviewData failed, returning fallback metrics:", err);
    return defaultAdminData;
  }
}
