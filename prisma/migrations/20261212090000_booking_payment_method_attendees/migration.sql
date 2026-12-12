-- نوع پرداخت هر رزرو (GATEWAY | CARD_TO_CARD | POS | CASH)
ALTER TABLE "Booking" ADD COLUMN IF NOT EXISTS "paymentMethod" TEXT;

-- رزروهای آنلاینِ قبلی که با درگاه پرداخت شده‌اند
UPDATE "Booking" SET "paymentMethod" = 'GATEWAY' WHERE "paidAt" IS NOT NULL AND "paymentMethod" IS NULL;

-- اطلاعات نفرات هر رزرو
CREATE TABLE IF NOT EXISTS "BookingAttendee" (
    "id" SERIAL NOT NULL,
    "bookingId" INTEGER NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "age" INTEGER,
    "gender" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookingAttendee_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "BookingAttendee_bookingId_idx" ON "BookingAttendee"("bookingId");

DO $$ BEGIN
  ALTER TABLE "BookingAttendee" ADD CONSTRAINT "BookingAttendee_bookingId_fkey"
    FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
