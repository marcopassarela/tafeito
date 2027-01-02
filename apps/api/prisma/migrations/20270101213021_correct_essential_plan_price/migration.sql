-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Professional" (
    "selectedPlan" TEXT NOT NULL DEFAULT 'ESSENCIAL',
    "selectedPlanPriceCents" INTEGER NOT NULL DEFAULT 4990,
    "userId" TEXT NOT NULL PRIMARY KEY,
    "tradeName" TEXT NOT NULL,
    "document" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "professionalEmail" TEXT,
    "category" TEXT,
    "serviceRegion" TEXT,
    "description" TEXT,
    "avatarData" TEXT,
    "city" TEXT,
    "state" TEXT,
    "street" TEXT,
    "neighborhood" TEXT,
    "postalCode" TEXT,
    "addressNumber" TEXT,
    "referencePoint" TEXT,
    "serviceRadius" INTEGER NOT NULL DEFAULT 50,
    "latitude" REAL,
    "longitude" REAL,
    "locationUpdatedAt" DATETIME,
    "publishedAt" DATETIME,
    CONSTRAINT "Professional_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Professional" ("addressNumber", "avatarData", "category", "city", "description", "document", "latitude", "locationUpdatedAt", "longitude", "neighborhood", "phone", "postalCode", "professionalEmail", "publishedAt", "referencePoint", "selectedPlan", "selectedPlanPriceCents", "serviceRadius", "serviceRegion", "state", "street", "tradeName", "userId") SELECT "addressNumber", "avatarData", "category", "city", "description", "document", "latitude", "locationUpdatedAt", "longitude", "neighborhood", "phone", "postalCode", "professionalEmail", "publishedAt", "referencePoint", "selectedPlan", "selectedPlanPriceCents", "serviceRadius", "serviceRegion", "state", "street", "tradeName", "userId" FROM "Professional";
DROP TABLE "Professional";
ALTER TABLE "new_Professional" RENAME TO "Professional";
CREATE UNIQUE INDEX "Professional_document_key" ON "Professional"("document");
CREATE INDEX "Professional_publishedAt_state_city_idx" ON "Professional"("publishedAt", "state", "city");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
