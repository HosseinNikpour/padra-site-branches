import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { BookingError, createBooking, loadTarget, parseTargetType } from "@/lib/booking";
import { NO_BRANCH_MESSAGE, resolveStaffBranch, targetScope } from "@/lib/branch-scope";
import { createStaffParty } from "@/lib/staff-party";
import { parsePaymentMethod } from "@/lib/payment-method";
import { PHONE_ERROR, parsePhone } from "@/lib/phone";
import { prisma } from "@/lib/prisma";

/**
 * رزرو حضوری توسط پرسنل (دسترسی: bookings.create یا bookings.manage)
 *  GET  → فهرست بازی‌ها و ایونت‌های فعال برای فرم
 *  POST → { type, id, date, startTime, quantity, customerName?, customerPhone?, note }
 * پرداخت ندارد؛ رزرو بلافاصله CONFIRMED می‌شود و از ظرفیت نوبت کم می‌شود.
 */
export async function GET() {
  const auth = await authorize(["bookings.create", "bookings.manage"]);

  if (!auth.ok) return auth.response;

  try {
    const scope = targetScope(auth.user.branchId);
    const [branch, games, events] = await Promise.all([
      resolveStaffBranch(auth.user.branchId),
      prisma.game.findMany({ where: { isActive: true, ...scope }, select: { id: true, name: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
      prisma.event.findMany({ where: { isActive: true, ...scope }, select: { id: true, title: true }, orderBy: { createdAt: "desc" } }),
    ]);

    return NextResponse.json({
      // شعبه از روی حساب کاربر تشخیص داده می‌شود و انتخابی نیست
      branch: branch ? { slug: branch.slug, name: branch.name } : null,
      games: games.map((g) => ({ id: g.id, name: g.name })),
      events: events.map((e) => ({ id: e.id, name: e.title })),
    });
  } catch (error) {
    console.error("STAFF BOOKING FORM GET ERROR:", error);
    return NextResponse.json({ error: "خطا در دریافت اطلاعات فرم" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await authorize(["bookings.create", "bookings.manage"]);

    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "اطلاعات نامعتبر است" }, { status: 400 });
    }

    // تولد و اردو: ثبت حضوری با پکیج‌ها
    if (body.type === "birthday" || body.type === "camp") {
      const branch = await resolveStaffBranch(auth.user.branchId);

      if (!branch) return NextResponse.json({ error: NO_BRANCH_MESSAGE }, { status: 400 });

      const result = await createStaffParty(body, { id: auth.user.id, name: auth.user.name }, branch);

      return NextResponse.json(result, { status: 201 });
    }

    const type = parseTargetType(body.type);
    const id = Number(body.id);
    const date = String(body.date ?? "");
    const startTime = String(body.startTime ?? "");
    const quantity = Number(body.quantity);
    const note = String(body.note ?? "").trim(); // اختیاری
    const customerName = String(body.customerName ?? "").trim().slice(0, 100) || "مشتری حضوری";
    const rawPhone = String(body.customerPhone ?? "").trim();
    const customerPhone = rawPhone ? parsePhone(rawPhone) : "";

    if (!type || !Number.isInteger(id)) {
      return NextResponse.json({ error: "بازی یا ایونت را انتخاب کنید" }, { status: 400 });
    }

    if (note.length > 500) {
      return NextResponse.json({ error: "توضیحات حداکثر ۵۰۰ کاراکتر باشد" }, { status: 400 });
    }

    if (customerPhone === null) {
      return NextResponse.json({ error: `${PHONE_ERROR} — یا خالی بگذارید` }, { status: 400 });
    }

    const target = await loadTarget(type, id);

    if (!target) {
      return NextResponse.json({ error: "مورد انتخاب‌شده پیدا نشد" }, { status: 404 });
    }

    // بازی/ایونتِ شعبه‌ی دیگر قابل ثبت نیست
    if (auth.user.branchId) {
      const owner =
        type === "game"
          ? await prisma.game.findUnique({ where: { id }, select: { branchId: true } })
          : await prisma.event.findUnique({ where: { id }, select: { branchId: true } });

      if (owner?.branchId && owner.branchId !== auth.user.branchId) {
        return NextResponse.json({ error: "این مورد متعلق به شعبه‌ی شما نیست" }, { status: 403 });
      }
    }

    const booking = await createBooking({
      target,
      date,
      startTime,
      quantity,
      customerName,
      customerPhone,
      discountCode: body.discountCode ? String(body.discountCode) : null,
      discountPercent: body.discountPercent === undefined || body.discountPercent === null || body.discountPercent === "" ? null : Number(body.discountPercent),
      paidAmount: body.paidAmount === undefined || body.paidAmount === null || body.paidAmount === "" ? null : Number(body.paidAmount),
      paymentMethod: parsePaymentMethod(body.paymentMethod),
      allowOverbook: body.allowOverbook === true,
      staff: { id: auth.user.id, name: auth.user.name, note: note || null },
    });

    return NextResponse.json({ id: booking.id, trackingCode: booking.trackingCode }, { status: 201 });
  } catch (error) {
    if (error instanceof BookingError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }

    console.error("STAFF BOOKING ERROR:", error);

    return NextResponse.json({ error: "خطا در ثبت رزرو" }, { status: 500 });
  }
}
