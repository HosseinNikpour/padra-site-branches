-- شعبه‌ی کاربر (خالی = مدیریت کل)
ALTER TABLE "User" ADD COLUMN "branchId" INTEGER;

ALTER TABLE "User" ADD CONSTRAINT "User_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
