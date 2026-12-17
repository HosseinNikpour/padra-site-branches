-- شماره کاور و شماره کمد هر نفر
ALTER TABLE "BookingAttendee" ADD COLUMN IF NOT EXISTS "coverNumber" TEXT;
ALTER TABLE "BookingAttendee" ADD COLUMN IF NOT EXISTS "lockerNumber" TEXT;
