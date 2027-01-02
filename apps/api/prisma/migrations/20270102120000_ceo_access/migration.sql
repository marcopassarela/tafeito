CREATE TABLE "CEOAccessToken" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "CEOAccessToken_expiresAt_idx"
ON "CEOAccessToken"("expiresAt");

CREATE TABLE "CEOSession" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" DATETIME
);

CREATE INDEX "CEOSession_expiresAt_idx"
ON "CEOSession"("expiresAt");

CREATE TABLE "CEOAccessAudit" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "event" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "CEOAccessAudit_event_createdAt_idx"
ON "CEOAccessAudit"("event", "createdAt");

CREATE INDEX "CEOAccessAudit_createdAt_idx"
ON "CEOAccessAudit"("createdAt");
