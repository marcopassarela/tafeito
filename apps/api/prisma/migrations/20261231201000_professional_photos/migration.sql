CREATE TABLE "ProfessionalPhoto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "professionalId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProfessionalPhoto_professionalId_fkey"
      FOREIGN KEY ("professionalId") REFERENCES "Professional" ("userId")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ProfessionalPhoto_professionalId_createdAt_idx"
ON "ProfessionalPhoto"("professionalId", "createdAt");