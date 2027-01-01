CREATE TABLE "ServiceMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "serviceRequestId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "ServiceMessage_serviceRequestId_fkey"
      FOREIGN KEY ("serviceRequestId") REFERENCES "ServiceRequest" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ServiceMessage_senderId_fkey"
      FOREIGN KEY ("senderId") REFERENCES "User" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ServiceMessage_serviceRequestId_expiresAt_createdAt_idx"
ON "ServiceMessage"("serviceRequestId", "expiresAt", "createdAt");

CREATE INDEX "ServiceMessage_expiresAt_idx"
ON "ServiceMessage"("expiresAt");