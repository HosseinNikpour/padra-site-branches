-- نتیجه‌ی مراحل بازی هر نفر (مثلاً "WWL--")
ALTER TABLE "BookingAttendee" ADD COLUMN IF NOT EXISTS "roundResults" TEXT;
