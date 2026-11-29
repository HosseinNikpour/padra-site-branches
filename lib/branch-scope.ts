import { prisma } from "@/lib/prisma";

/**
 * محدوده‌ی شعبه‌ی کاربر:
 *  - کاربر شعبه‌دار فقط رزروهای شعبه‌ی خودش (بازی/ایونت/تولد/اردوی آن شعبه) را می‌بیند.
 *  - بازی و ایونتی که هنوز شعبه ندارد برای همه دیده می‌شود.
 *  - کاربر بدون شعبه (مدیریت کل) همه را می‌بیند.
 */
export function bookingScope(branchId: number | null | undefined) {
  if (!branchId) return {};

  return {
    OR: [
      { branchId },
      { game: { branchId } },
      { event: { branchId } },
      { game: { branchId: null } },
      { event: { branchId: null } },
    ],
  };
}

/**
 * کاربرانی که مدیرِ یک شعبه می‌بیند:
 *  - پرسنل همان شعبه
 *  - مشتریانی که حداقل یک رزرو در همان شعبه دارند
 * مدیر سیستم (بدون شعبه) همه را می‌بیند.
 */
export function userScope(branchId: number | null | undefined) {
  if (!branchId) return {};

  return {
    OR: [
      { branchId, role: { code: { not: "CUSTOMER" } } },
      { role: { code: "CUSTOMER" }, bookings: { some: bookingScope(branchId) } },
    ],
  };
}

/** فیلتر بازی/ایونت برای کاربر شعبه‌دار */
export function targetScope(branchId: number | null | undefined) {
  return branchId ? { OR: [{ branchId }, { branchId: null }] } : {};
}

/**
 * شعبه‌ی ثبت رزرو حضوری تولد/اردو: شعبه‌ی خودِ کاربر.
 * کاربر بدون شعبه (مدیریت کل) در اولین شعبه‌ی فعال ثبت می‌کند؛ نام شعبه در فرم نمایش داده می‌شود.
 * برای ثبت در شعبه‌ی دیگر، شعبه‌ی حساب کاربر را در «کاربران» تعیین کنید.
 */
export async function resolveStaffBranch(userBranchId: number | null | undefined) {
  if (userBranchId) {
    return prisma.branch.findFirst({ where: { id: userBranchId, isActive: true } });
  }

  return prisma.branch.findFirst({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
}

export const NO_BRANCH_MESSAGE = "هیچ شعبه‌ی فعالی تعریف نشده است. ابتدا از «شعبه‌ها» یک شعبه بسازید";
