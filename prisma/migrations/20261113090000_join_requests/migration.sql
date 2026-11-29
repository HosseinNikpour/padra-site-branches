-- CreateTable
CREATE TABLE "JoinRequest" (
    "id" SERIAL NOT NULL,
    "activity" TEXT NOT NULL DEFAULT 'لیزرتگ',
    "branchId" INTEGER,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "partySize" INTEGER NOT NULL,
    "groupType" TEXT NOT NULL,
    "ageRanges" TEXT[],
    "slots" TEXT[],
    "acceptMixedAges" BOOLEAN NOT NULL DEFAULT true,
    "acceptMixedGender" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "source" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "groupLabel" TEXT,
    "adminNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JoinRequest_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "JoinRequest_status_branchId_idx" ON "JoinRequest"("status", "branchId");
CREATE INDEX "JoinRequest_phone_idx" ON "JoinRequest"("phone");

ALTER TABLE "JoinRequest" ADD CONSTRAINT "JoinRequest_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
