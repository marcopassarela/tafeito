CREATE TABLE "Review" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "professionalId" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "rating" REAL NOT NULL,
    "comment" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Review_professionalId_fkey"
      FOREIGN KEY ("professionalId") REFERENCES "Professional" ("userId")
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Review_clientId_fkey"
      FOREIGN KEY ("clientId") REFERENCES "User" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Review_professionalId_clientId_key"
ON "Review"("professionalId", "clientId");

CREATE INDEX "Review_professionalId_createdAt_idx"
ON "Review"("professionalId", "createdAt");