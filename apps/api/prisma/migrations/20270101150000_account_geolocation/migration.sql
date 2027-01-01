ALTER TABLE "User" ADD COLUMN "latitude" REAL;
ALTER TABLE "User" ADD COLUMN "longitude" REAL;
ALTER TABLE "User" ADD COLUMN "locationUpdatedAt" DATETIME;

ALTER TABLE "Professional" ADD COLUMN "latitude" REAL;
ALTER TABLE "Professional" ADD COLUMN "longitude" REAL;
ALTER TABLE "Professional" ADD COLUMN "locationUpdatedAt" DATETIME;
