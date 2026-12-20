-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "noticeKey" TEXT;

-- AlterTable
ALTER TABLE "EmailLog" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "campaignId" TEXT,
ADD COLUMN     "deliveryData" JSONB,
ADD COLUMN     "leaseId" TEXT,
ADD COLUMN     "nextAttemptAt" TIMESTAMP(3),
ADD COLUMN     "unsubscribeToken" TEXT;

-- AlterTable
ALTER TABLE "Subscription" ADD COLUMN     "workspaceId" TEXT;

-- AlterTable
ALTER TABLE "PaymentTransaction" ADD COLUMN     "workspaceId" TEXT;

-- AlterTable
ALTER TABLE "BroadcastBlast" ADD COLUMN     "requestKey" TEXT;

-- CreateTable
CREATE TABLE IF NOT EXISTS "AppSumoRedemption" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "tier" INTEGER NOT NULL DEFAULT 1,
    "userId" TEXT,
    "workspaceId" TEXT,
    "redeemedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppSumoRedemption_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "AppSumoRedemption_code_key" ON "AppSumoRedemption"("code");

-- CreateIndex
CREATE UNIQUE INDEX "EmailLog_unsubscribeToken_key" ON "EmailLog"("unsubscribeToken");

-- CreateIndex
CREATE INDEX "EmailLog_status_nextAttemptAt_idx" ON "EmailLog"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "EmailLog_workspaceId_createdAt_idx" ON "EmailLog"("workspaceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailLog_campaignId_to_key" ON "EmailLog"("campaignId", "to");

-- CreateIndex
CREATE UNIQUE INDEX "Subscription_workspaceId_key" ON "Subscription"("workspaceId");

-- CreateIndex
CREATE UNIQUE INDEX "BroadcastBlast_workspaceId_requestKey_key" ON "BroadcastBlast"("workspaceId", "requestKey");

-- AddForeignKey
ALTER TABLE "EmailLog" ADD CONSTRAINT "EmailLog_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "BroadcastBlast"("id") ON DELETE SET NULL ON UPDATE CASCADE;
