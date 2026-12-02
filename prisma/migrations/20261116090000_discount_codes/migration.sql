-- کد تخفیف
CREATE TABLE "DiscountCode" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT,
    "type" TEXT NOT NULL DEFAULT 'PERCENT',
    "value" INTEGER NOT NULL,
    "maxDiscount" INTEGER,
    "minAmount" INTEGER,
    "maxUses" INTEGER,
    "startsAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "kinds" TEXT[],
    "branchId" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" INTEGER,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DiscountCode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DiscountCode_code_key" ON "DiscountCode"("code");
CREATE INDEX "DiscountCode_isActive_idx" ON "DiscountCode"("isActive");
ALTER TABLE "DiscountCode" ADD CONSTRAINT "DiscountCode_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- رزرو: کد و مبلغ تخفیف
ALTER TABLE "Booking" ADD COLUMN "discountCodeId" INTEGER;
ALTER TABLE "Booking" ADD COLUMN "discountCode" TEXT;
ALTER TABLE "Booking" ADD COLUMN "discountAmount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_discountCodeId_fkey" FOREIGN KEY ("discountCodeId") REFERENCES "DiscountCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- بازی و ایونت: امکان استفاده از کد تخفیف
ALTER TABLE "Game" ADD COLUMN "allowDiscount" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Event" ADD COLUMN "allowDiscount" BOOLEAN NOT NULL DEFAULT true;

-- شعبه‌ی هر رزرو روی خودِ رزرو هم ذخیره می‌شود (قبلاً فقط تولد و اردو داشتند)
UPDATE "Booking" AS b SET "branchId" = g."branchId" FROM "Game" AS g WHERE b."gameId" = g."id" AND b."branchId" IS NULL;
UPDATE "Booking" AS b SET "branchId" = e."branchId" FROM "Event" AS e WHERE b."eventId" = e."id" AND b."branchId" IS NULL;
