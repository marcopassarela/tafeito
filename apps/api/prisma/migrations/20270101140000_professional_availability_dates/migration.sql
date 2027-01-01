CREATE TABLE "ProfessionalAvailabilityDate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "professionalId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "isAvailable" BOOLEAN NOT NULL,
    CONSTRAINT "ProfessionalAvailabilityDate_professionalId_fkey"
      FOREIGN KEY ("professionalId") REFERENCES "Professional" ("userId")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ProfessionalAvailabilityDate_professionalId_date_key"
ON "ProfessionalAvailabilityDate"("professionalId", "date");

CREATE INDEX "ProfessionalAvailabilityDate_professionalId_date_idx"
ON "ProfessionalAvailabilityDate"("professionalId", "date");

CREATE TABLE "ProfessionalAvailabilityDateInterval" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "dateId" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    CONSTRAINT "ProfessionalAvailabilityDateInterval_dateId_fkey"
      FOREIGN KEY ("dateId") REFERENCES "ProfessionalAvailabilityDate" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ProfessionalAvailabilityDateInterval_dateId_idx"
ON "ProfessionalAvailabilityDateInterval"("dateId");