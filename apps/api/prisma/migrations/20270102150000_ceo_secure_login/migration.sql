CREATE TABLE "CEOAccessChallenge" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "CEOAccessChallenge_expiresAt_idx"
ON "CEOAccessChallenge"("expiresAt");
