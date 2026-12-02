import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { readDiscountBody } from "@/lib/discount-body";
import { prisma } from "@/lib/prisma";

/** کد تخفیف شعبه‌دار: کاربر شعبه‌دار فقط کدهای شعبه‌ی خودش را می‌بیند و می‌سازد؛ مدیر سیستم همه را. */
export async function GET() {
  try {
    const auth = await authorize("bookings.view");
    if (!auth.ok) return auth.response;

    const codes = await prisma.discountCode.findMany({
      where: auth.user.branchId ? { branchId: auth.user.branchId } : undefined,
      include: { branch: { select: { id: true, name: true } } },
      orderBy: { id: "desc" },
    });

    const usage = await prisma.booking.groupBy({
      by: ["discountCodeId"],
      where: {
        discountCodeId: { in: codes.map((c) => c.id) },
        OR: [{ status: "CONFIRMED" }, { status: "PENDING", expiresAt: { gt: new Date() } }],
      },
      _count: { _all: true },
      _sum: { discountAmount: true },
    });
    const byId = new Map(usage.map((u) => [u.discountCodeId, u]));

    return NextResponse.json(
      codes.map((c) => ({
        ...c,
        uses: byId.get(c.id)?._count._all ?? 0,
        totalDiscount: byId.get(c.id)?._sum.discountAmount ?? 0,
      }))
    );
  } catch (error) {
    console.error("DISCOUNT CODES GET ERROR:", error);
    return NextResponse.json({ error: "دیتابیس برای کدهای تخفیف آماده نیست (مایگریشن اجرا نشده)" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await authorize("bookings.manage");
    if (!auth.ok) return auth.response;

    const parsed = readDiscountBody(await request.json());
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

    if (await prisma.discountCode.findUnique({ where: { code: parsed.data.code } })) {
      return NextResponse.json({ error: "این کد قبلاً ثبت شده است" }, { status: 409 });
    }

    const created = await prisma.discountCode.create({
      data: {
        ...parsed.data,
        // کاربر شعبه‌دار فقط برای شعبه‌ی خودش کد می‌سازد
        branchId: auth.user.branchId ?? parsed.data.branchId,
        createdById: auth.user.id,
        createdByName: auth.user.name,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("DISCOUNT CODES POST ERROR:", error);
    return NextResponse.json({ error: "خطا در ثبت کد تخفیف" }, { status: 500 });
  }
}
