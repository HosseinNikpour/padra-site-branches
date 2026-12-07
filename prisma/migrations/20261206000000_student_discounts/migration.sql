CREATE TABLE "StudentDiscount" (
  "id" SERIAL NOT NULL,
  "fullName" TEXT NOT NULL,
  "studentNumber" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "university" TEXT NOT NULL,
  "note" TEXT,
  "totalCredits" INTEGER NOT NULL DEFAULT 5,
  "discountAmount" INTEGER NOT NULL DEFAULT 200000,
  "registeredById" INTEGER,
  "registeredByName" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "StudentDiscount_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "StudentDiscountRedemption" (
  "id" SERIAL NOT NULL,
  "studentId" INTEGER NOT NULL,
  "usedDate" DATE NOT NULL,
  "amount" INTEGER NOT NULL DEFAULT 200000,
  "redeemedById" INTEGER,
  "redeemedByName" TEXT NOT NULL,
  "note" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StudentDiscountRedemption_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StudentDiscount_studentNumber_key" ON "StudentDiscount"("studentNumber");
CREATE INDEX "StudentDiscount_phone_idx" ON "StudentDiscount"("phone");
CREATE INDEX "StudentDiscount_fullName_idx" ON "StudentDiscount"("fullName");
CREATE INDEX "StudentDiscount_createdAt_idx" ON "StudentDiscount"("createdAt");
CREATE UNIQUE INDEX "StudentDiscountRedemption_studentId_usedDate_key" ON "StudentDiscountRedemption"("studentId", "usedDate");
CREATE INDEX "StudentDiscountRedemption_usedDate_idx" ON "StudentDiscountRedemption"("usedDate");
CREATE INDEX "StudentDiscountRedemption_redeemedById_idx" ON "StudentDiscountRedemption"("redeemedById");
ALTER TABLE "StudentDiscountRedemption" ADD CONSTRAINT "StudentDiscountRedemption_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "StudentDiscount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
