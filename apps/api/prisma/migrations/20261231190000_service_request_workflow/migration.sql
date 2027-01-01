ALTER TABLE "ServiceRequest"
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'OPEN';

ALTER TABLE "ServiceRequest"
ADD COLUMN "selectedProfessionalId" TEXT REFERENCES "Professional"("userId") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ServiceRequest"
ADD COLUMN "selectedAt" DATETIME;

CREATE INDEX "ServiceRequest_status_createdAt_idx"
ON "ServiceRequest"("status", "createdAt");

CREATE INDEX "ServiceRequest_selectedProfessionalId_idx"
ON "ServiceRequest"("selectedProfessionalId");

CREATE TABLE "ServiceRequestInterest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "serviceRequestId" TEXT NOT NULL,
    "professionalId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ServiceRequestInterest_serviceRequestId_fkey"
      FOREIGN KEY ("serviceRequestId") REFERENCES "ServiceRequest" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ServiceRequestInterest_professionalId_fkey"
      FOREIGN KEY ("professionalId") REFERENCES "Professional" ("userId")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ServiceRequestInterest_serviceRequestId_professionalId_key"
ON "ServiceRequestInterest"("serviceRequestId", "professionalId");

CREATE INDEX "ServiceRequestInterest_professionalId_createdAt_idx"
ON "ServiceRequestInterest"("professionalId", "createdAt");

CREATE TABLE "Notification" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "serviceRequestId" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "readAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Notification_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Notification_serviceRequestId_fkey"
      FOREIGN KEY ("serviceRequestId") REFERENCES "ServiceRequest" ("id")
      ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "Notification_userId_createdAt_idx"
ON "Notification"("userId", "createdAt");

CREATE INDEX "Notification_userId_readAt_idx"
ON "Notification"("userId", "readAt");

CREATE INDEX "Notification_serviceRequestId_idx"
ON "Notification"("serviceRequestId");
