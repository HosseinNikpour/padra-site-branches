import { NextResponse } from "next/server";

import { BookingError, loadTarget } from "@/lib/booking";
import { DISCOUNT_KINDS, resolveDiscount, type DiscountKind } from "@/lib/discount";
import { prisma } from "@/lib/prisma";
import { getClientIp, rateLimit } from "@/lib/rate-limit";

/**
 * پیش‌نمایش کد تخفیف (فقط نمایش مبلغ؛ مبلغ نهایی هنگام ثبت رزرو دوباره در سرور حساب می‌شود).
 * body: { code, kind, amount, targetId? (بازی/ایونت), branch? (slug برای تولد/اردو) }
 */
export async function POST(request: Request) {
  try {
    const limit = await rateLimit(`discount:ip:${getClientIp(request)}`, 30, 10 * 60 * 1000);
    if (!limit.allowed) return NextResponse.json({ error: "تعداد درخواست‌ها زیاد است. کمی بعد دوباره امتحان کنید" }, { status: 429 });

    const body = await request.json().catch(() => null);
    const kind = body?.kind as DiscountKind;
    const amount = Number(body?.amount);

    if (!DISCOUNT_KINDS.includes(kind) || !Number.isInteger(amount) || amount < 0 || amount > 10_000_000_000) {
      return NextResponse.json({ error: "درخواست نامعتبر است" }, { status: 400 });
    }

    let branchId: number | null = null;

    if (kind === "game" || kind === "event") {
      const target = await loadTarget(kind, Number(body.targetId));

      if (!target) return NextResponse.json({ error: "مورد درخواستی پیدا نشد" }, { status: 404 });
      if (!target.allowDiscount) return NextResponse.json({ error: "برای این مورد امکان استفاده از کد تخفیف وجود ندارد" }, { status: 400 });

      branchId = target.branchId;
    } else {
      const branch = await prisma.branch.findFirst({ where: { slug: String(body.branch ?? ""), isActive: true }, select: { id: true } });

      if (!branch) return NextResponse.json({ error: "شعبه پیدا نشد" }, { status: 404 });

      branchId = branch.id;
    }

    const applied = await resolveDiscount(prisma, { code: body.code, kind, amount, branchId });

    return NextResponse.json({ ok: true, code: applied.code, discount: applied.discount, final: applied.final });
  } catch (error) {
    if (error instanceof BookingError) return NextResponse.json({ error: error.message }, { status: error.status });

    console.error("DISCOUNT VALIDATE ERROR:", error);
    return NextResponse.json({ error: "خطا در بررسی کد تخفیف" }, { status: 500 });
  }
}
