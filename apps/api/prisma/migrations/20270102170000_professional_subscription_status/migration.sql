ALTER TABLE "Professional"
ADD COLUMN "subscriptionStatus" TEXT NOT NULL DEFAULT 'NOT_CONFIGURED';

ALTER TABLE "Professional"
ADD COLUMN "subscriptionCancelledAt" DATETIME;