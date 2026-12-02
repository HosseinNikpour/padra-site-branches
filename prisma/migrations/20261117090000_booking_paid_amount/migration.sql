-- مبلغ پرداخت‌شده‌ی هر رزرو
ALTER TABLE "Booking" ADD COLUMN "paidAmount" INTEGER NOT NULL DEFAULT 0;

-- رزروهای قطعی قبلی: پرداخت آنلاین‌شده‌ها و رزروهای حضوری را کاملاً پرداخت‌شده فرض می‌کنیم
UPDATE "Booking" SET "paidAmount" = "amount" WHERE "status" = 'CONFIRMED' AND ("paidAt" IS NOT NULL OR "source" = 'STAFF');
