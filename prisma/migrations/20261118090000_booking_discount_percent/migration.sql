-- درصد تخفیف دستی رزرو (ثبت حضوری و ویرایش)
ALTER TABLE "Booking" ADD COLUMN "discountPercent" INTEGER NOT NULL DEFAULT 0;
