CREATE TABLE "ProfessionalAvailability" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "professionalId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startTime" TEXT,
    "endTime" TEXT,
    CONSTRAINT "ProfessionalAvailability_professionalId_fkey"
      FOREIGN KEY ("professionalId") REFERENCES "Professional" ("userId")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ProfessionalAvailability_professionalId_weekday_key"
ON "ProfessionalAvailability"("professionalId", "weekday");

CREATE INDEX "ProfessionalAvailability_professionalId_idx"
ON "ProfessionalAvailability"("professionalId");