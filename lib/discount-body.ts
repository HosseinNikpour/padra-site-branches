import { DISCOUNT_KINDS, normalizeCode } from "@/lib/discount";
import { isValidDate } from "@/lib/availability";

const int = (v: unknown) => (v === null || v === undefined || v === "" ? null : Math.trunc(Number(v)));

/** تاریخ «YYYY-MM-DD» به وقت تهران: شروع = ابتدای روز، انقضا = پایان روز */
const at = (date: unknown, end: boolean) =>
  isValidDate(date) ? new Date(`${date}T${end ? "23:59:59" : "00:00:00"}+03:30`) : null;

export function readDiscountBody(body: Record<string, unknown>) {
  const code = normalizeCode(body.code);
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return { error: "کد باید ۳ تا ۳۰ حرف انگلیسی، عدد یا خط تیره باشد" } as const;

  const type = body.type === "FIXED" ? "FIXED" : "PERCENT";
  const value = int(body.value);

  if (value === null || !Number.isFinite(value) || value < 1) return { error: "مقدار تخفیف را وارد کنید" } as const;
  if (type === "PERCENT" && value > 100) return { error: "درصد تخفیف نمی‌تواند بیشتر از ۱۰۰ باشد" } as const;

  const kinds = [...new Set(Array.isArray(body.kinds) ? body.kinds.map(String) : [])].filter((k) =>
    (DISCOUNT_KINDS as readonly string[]).includes(k)
  );
  if (kinds.length === 0) return { error: "حداقل یک نوع رزرو را انتخاب کنید" } as const;

  const startsAt = at(body.startsAt, false);
  const expiresAt = at(body.expiresAt, true);
  if (startsAt && expiresAt && expiresAt < startsAt) return { error: "تاریخ انقضا قبل از تاریخ شروع است" } as const;

  const maxDiscount = int(body.maxDiscount);
  const minAmount = int(body.minAmount);
  const maxUses = int(body.maxUses);
  const branchId = int(body.branchId);

  return {
    data: {
      code,
      title: String(body.title ?? "").trim().slice(0, 100) || null,
      type,
      value,
      maxDiscount: type === "PERCENT" && maxDiscount && maxDiscount > 0 ? maxDiscount : null,
      minAmount: minAmount && minAmount > 0 ? minAmount : null,
      maxUses: maxUses && maxUses > 0 ? maxUses : null,
      startsAt,
      expiresAt,
      kinds,
      branchId: branchId && branchId > 0 ? branchId : null,
      isActive: typeof body.isActive === "boolean" ? body.isActive : true,
    },
  } as const;
}
