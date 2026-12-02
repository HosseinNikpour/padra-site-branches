import type { DiscountCode, Prisma } from "@prisma/client";

import { normalizeDigits } from "@/lib/availability";
import { BookingError } from "@/lib/booking-error";

export const DISCOUNT_KINDS = ["game", "event", "birthday", "camp"] as const;
export type DiscountKind = (typeof DISCOUNT_KINDS)[number];

export const KIND_LABEL: Record<DiscountKind, string> = { game: "بازی", event: "ایونت", birthday: "تولد", camp: "اردو" };

type Db = Pick<Prisma.TransactionClient, "discountCode" | "booking">;

const fa = (n: number) => n.toLocaleString("fa-IR");

/** کد را بزرگ، بدون فاصله و با ارقام انگلیسی ذخیره/جست‌وجو می‌کنیم */
export function normalizeCode(raw: unknown) {
  return normalizeDigits(String(raw ?? "")).replace(/\s+/g, "").toUpperCase();
}

/** تعداد استفاده‌ی فعال (رزرو قطعی یا در مهلت پرداخت) */
export async function usesOf(db: Db, codeId: number) {
  return db.booking.count({
    where: {
      discountCodeId: codeId,
      OR: [{ status: "CONFIRMED" }, { status: "PENDING", expiresAt: { gt: new Date() } }],
    },
  });
}

/** مبلغ تخفیف برای یک مبلغ رزرو */
export function discountFor(row: Pick<DiscountCode, "type" | "value" | "maxDiscount">, amount: number) {
  if (row.type === "PERCENT") {
    const raw = Math.floor((amount * row.value) / 100);

    return Math.min(amount, row.maxDiscount ? Math.min(raw, row.maxDiscount) : raw);
  }

  return Math.min(amount, row.value);
}

export type AppliedDiscount = { row: DiscountCode; code: string; discount: number; final: number };

/**
 * اعتبارسنجی کد برای یک رزرو؛ در صورت خطا BookingError با پیام فارسی می‌اندازد.
 * branchId: شعبه‌ی خودِ رزرو (برای کدهای مخصوص یک شعبه)
 */
export async function resolveDiscount(
  db: Db,
  input: { code: unknown; kind: DiscountKind; amount: number; branchId: number | null }
): Promise<AppliedDiscount> {
  const code = normalizeCode(input.code);

  if (!code) throw new BookingError(400, "کد تخفیف را وارد کنید");

  const row = await db.discountCode.findUnique({ where: { code } });

  if (!row || !row.isActive) throw new BookingError(400, "کد تخفیف معتبر نیست");

  const now = new Date();

  if (row.startsAt && row.startsAt > now) throw new BookingError(400, "این کد هنوز فعال نشده است");
  if (row.expiresAt && row.expiresAt < now) throw new BookingError(400, "مهلت استفاده از این کد تمام شده است");
  if (!row.kinds.includes(input.kind)) throw new BookingError(400, `این کد برای رزرو ${KIND_LABEL[input.kind]} قابل استفاده نیست`);
  if (row.branchId && input.branchId && row.branchId !== input.branchId) throw new BookingError(400, "این کد مخصوص شعبه‌ی دیگری است");
  if (row.minAmount && input.amount < row.minAmount) throw new BookingError(400, `حداقل مبلغ رزرو برای این کد ${fa(row.minAmount)} تومان است`);
  if (row.maxUses !== null && (await usesOf(db, row.id)) >= row.maxUses) throw new BookingError(400, "ظرفیت استفاده از این کد تمام شده است");

  const discount = discountFor(row, input.amount);

  if (discount <= 0) throw new BookingError(400, "این کد برای این رزرو تخفیفی ندارد");

  return { row, code: row.code, discount, final: input.amount - discount };
}

/** داخل تراکنشِ ساخت رزرو: برای کدهای محدود، همزمانی را قفل و دوباره بررسی می‌کند. */
export async function ensureUsesLeft(tx: Prisma.TransactionClient, row: DiscountCode) {
  if (row.maxUses === null) return;

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${7_000_000_000 + row.id})`;

  if ((await usesOf(tx, row.id)) >= row.maxUses) {
    throw new BookingError(409, "ظرفیت استفاده از این کد همین الان تمام شد");
  }
}

/** فیلدهای ذخیره‌ی تخفیف روی رزرو */
export function discountData(applied: AppliedDiscount | null) {
  return applied
    ? { discountCodeId: applied.row.id, discountCode: applied.code, discountAmount: applied.discount }
    : {};
}
