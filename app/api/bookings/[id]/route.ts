import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { BookingError, changeBookingStatus, resolvePaidAmount } from "@/lib/booking";
import { editBooking } from "@/lib/booking-edit";
import { bookingScope } from "@/lib/branch-scope";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

const STATUSES = ["PENDING", "CONFIRMED", "CANCELLED"] as const;

/** تغییر وضعیت رزرو توسط ادمین: PENDING | CONFIRMED | CANCELLED */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await authorize("bookings.manage");
    if (!auth.ok) return auth.response;

    const { id: rawId } = await params;
    const id = Number(rawId);
    const body = await request.json().catch(() => null);
    const status = body?.status;

    // ثبت/ویرایش مبلغ پرداخت‌شده (بدون تغییر وضعیت)
    if (status === undefined && body && "paidAmount" in body && Number.isInteger(id)) {
      const row = await prisma.booking.findFirst({ where: { id, ...bookingScope(auth.user.branchId) }, select: { id: true, amount: true } });

      if (!row) return NextResponse.json({ error: "رزرو پیدا نشد یا متعلق به شعبه‌ی شما نیست" }, { status: 403 });

      const paidAmount = resolvePaidAmount(Number(body.paidAmount), row.amount);
      await prisma.booking.update({ where: { id }, data: { paidAmount } });

      return NextResponse.json({ id, paidAmount, remaining: row.amount - paidAmount });
    }

    if (
      !Number.isInteger(id) ||
      !STATUSES.includes(status as (typeof STATUSES)[number])
    ) {
      return NextResponse.json(
        { error: "اطلاعات نامعتبر است" },
        { status: 400 }
      );
    }

    // کاربر شعبه‌دار فقط رزروهای شعبه‌ی خودش را تغییر می‌دهد
    const allowed = await prisma.booking.findFirst({ where: { id, ...bookingScope(auth.user.branchId) }, select: { id: true } });

    if (!allowed) {
      return NextResponse.json({ error: "این رزرو متعلق به شعبه‌ی شما نیست" }, { status: 403 });
    }

    const booking = await changeBookingStatus(
      id,
      status as (typeof STATUSES)[number],
      { id: auth.user.id }
    );

    return NextResponse.json({ id: booking.id, status: booking.status });
  } catch (error) {
    if (error instanceof BookingError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status }
      );
    }

    console.error("UPDATE BOOKING ERROR:", error);

    return NextResponse.json(
      { error: "خطا در تغییر وضعیت رزرو" },
      { status: 500 }
    );
  }
}

/** ویرایش کامل رزرو توسط ادمین (مشخصات، تاریخ و ساعت، تعداد نفرات، مبلغ‌ها) */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await authorize("bookings.manage");
    if (!auth.ok) return auth.response;

    const id = Number((await params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "شناسه معتبر نیست" }, { status: 400 });

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "اطلاعات نامعتبر است" }, { status: 400 });

    const booking = await editBooking(id, body, { id: auth.user.id, name: auth.user.name, branchId: auth.user.branchId ?? null });

    return NextResponse.json({ id: booking.id, ok: true });
  } catch (error) {
    if (error instanceof BookingError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }

    console.error("BOOKING EDIT ERROR:", error);
    return NextResponse.json({ error: "خطا در ویرایش رزرو" }, { status: 500 });
  }
}
