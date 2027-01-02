ALTER TABLE "Professional" ADD COLUMN "avatarPathname" TEXT;

PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_ProfessionalPhoto" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "professionalId" TEXT NOT NULL,
    "data" TEXT,
    "pathname" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProfessionalPhoto_professionalId_fkey"
      FOREIGN KEY ("professionalId") REFERENCES "Professional" ("userId")
      ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "new_ProfessionalPhoto" (
    "id", "professionalId", "data", "createdAt"
)
SELECT "id", "professionalId", "data", "createdAt"
FROM "ProfessionalPhoto";

DROP TABLE "ProfessionalPhoto";

ALTER TABLE "new_ProfessionalPhoto" RENAME TO "ProfessionalPhoto";

CREATE INDEX "ProfessionalPhoto_professionalId_createdAt_idx"
ON "ProfessionalPhoto"("professionalId", "createdAt");

CREATE TABLE "UserPhotoKey" (
    "userId" TEXT NOT NULL PRIMARY KEY,
    "wrappedKey" TEXT NOT NULL,
    "wrapIv" TEXT NOT NULL,
    "wrapAuthTag" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserPhotoKey_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User" ("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "PendingBlobDeletion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "pathname" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" DATETIME
);

CREATE UNIQUE INDEX "PendingBlobDeletion_pathname_key"
ON "PendingBlobDeletion"("pathname");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;