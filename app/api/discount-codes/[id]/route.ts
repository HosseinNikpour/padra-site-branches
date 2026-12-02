import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { readDiscountBody } from "@/lib/discount-body";
import { prisma } from "@/lib/prisma";

type Ctx = { params: Promise<{ id: string }> };

async function owned(id: number, branchId: number | null | undefined) {
  const row = await prisma.discountCode.findUnique({ where: { id } });

  if (!row) return { status: 404, error: "کد پیدا نشد" } as const;
  if (branchId && row.branchId !== branchId) return { status: 403, error: "این کد متعلق به شعبه‌ی شما نیست" } as const;

  return { row } as const;
}

export async function PUT(request: Request, { params }: Ctx) {
  try {
    const auth = await authorize("bookings.manage");
    if (!auth.ok) return auth.response;

    const id = Number((await params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "شناسه معتبر نیست" }, { status: 400 });

    const found = await owned(id, auth.user.branchId);
    if ("error" in found) return NextResponse.json({ error: found.error }, { status: found.status });

    const parsed = readDiscountBody(await request.json());
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const clash = await prisma.discountCode.findUnique({ where: { code: parsed.data.code } });
    if (clash && clash.id !== id) return NextResponse.json({ error: "این کد قبلاً ثبت شده است" }, { status: 409 });

    return NextResponse.json(
      await prisma.discountCode.update({
        where: { id },
        data: { ...parsed.data, branchId: auth.user.branchId ?? parsed.data.branchId },
      })
    );
  } catch (error) {
    console.error("DISCOUNT CODES PUT ERROR:", error);
    return NextResponse.json({ error: "خطا در ویرایش کد" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const auth = await authorize("bookings.manage");
    if (!auth.ok) return auth.response;

    const id = Number((await params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "شناسه معتبر نیست" }, { status: 400 });

    const found = await owned(id, auth.user.branchId);
    if ("error" in found) return NextResponse.json({ error: found.error }, { status: found.status });

    if ((await prisma.booking.count({ where: { discountCodeId: id } })) > 0) {
      return NextResponse.json({ error: "این کد در رزروها استفاده شده است؛ به‌جای حذف، آن را غیرفعال کنید" }, { status: 409 });
    }

    await prisma.discountCode.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DISCOUNT CODES DELETE ERROR:", error);
    return NextResponse.json({ error: "خطا در حذف کد" }, { status: 500 });
  }
}
