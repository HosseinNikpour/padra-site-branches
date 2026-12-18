import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { bookingScope } from "@/lib/branch-scope";
import { PHONE_ERROR, parsePhone } from "@/lib/phone";
import { prisma } from "@/lib/prisma";

type Params = { params: Promise<{ id: string }> };

const READ = ["bookings.view", "bookings.create", "bookings.manage"];
const WRITE = ["bookings.create", "bookings.manage"];

const MAX_ATTENDEES = 300;

async function loadBooking(id: number, branchId: number | null | undefined) {
  return prisma.booking.findFirst({
    where: { id, ...bookingScope(branchId) },
    include: {
      game: { select: { name: true } },
      event: { select: { title: true } },
      attendees: { orderBy: { id: "asc" } },
    },
  });
}

/**
 * اطلاعات نفرات یک رزرو (بازی/ایونت)
 *  GET → خلاصه‌ی رزرو + نفرات ثبت‌شده
 *  PUT → { attendees: [{ fullName, phone?, age?, gender?, note? }] } — جایگزین کل فهرست قبلی می‌شود
 */
export async function GET(_request: Request, { params }: Params) {
  try {
    const auth = await authorize(READ);
    if (!auth.ok) return auth.response;

    const id = Number((await params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "شناسه معتبر نیست" }, { status: 400 });

    const booking = await loadBooking(id, auth.user.branchId);
    if (!booking) return NextResponse.json({ error: "رزرو پیدا نشد یا متعلق به شعبه‌ی شما نیست" }, { status: 404 });

    if (!booking.gameId && !booking.eventId) {
      return NextResponse.json({ error: "ثبت اطلاعات نفرات فقط برای رزرو بازی و ایونت است" }, { status: 400 });
    }

    return NextResponse.json({
      booking: {
        id: booking.id,
        title: booking.game?.name ?? booking.event?.title ?? "",
        kind: booking.gameId ? "game" : "event",
        date: booking.date.toISOString().slice(0, 10),
        startTime: booking.startTime,
        endTime: booking.endTime,
        customerName: booking.customerName,
        customerPhone: booking.customerPhone,
        quantity: booking.quantity,
        status: booking.status,
        trackingCode: booking.trackingCode,
      },
      attendees: booking.attendees.map((a) => ({
        id: a.id,
        fullName: a.fullName,
        phone: a.phone ?? "",
        age: a.age,
        gender: a.gender ?? "",
        note: a.note ?? "",
        coverNumber: a.coverNumber ?? "",
        lockerNumber: a.lockerNumber ?? "",
      })),
    });
  } catch (error) {
    console.error("ATTENDEES GET ERROR:", error);
    return NextResponse.json({ error: "خطا در دریافت اطلاعات نفرات" }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    const auth = await authorize(WRITE);
    if (!auth.ok) return auth.response;

    const id = Number((await params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "شناسه معتبر نیست" }, { status: 400 });

    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.attendees)) {
      return NextResponse.json({ error: "اطلاعات نامعتبر است" }, { status: 400 });
    }

    const booking = await loadBooking(id, auth.user.branchId);
    if (!booking) return NextResponse.json({ error: "رزرو پیدا نشد یا متعلق به شعبه‌ی شما نیست" }, { status: 404 });

    if (!booking.gameId && !booking.eventId) {
      return NextResponse.json({ error: "ثبت اطلاعات نفرات فقط برای رزرو بازی و ایونت است" }, { status: 400 });
    }

    if (booking.status === "CANCELLED") {
      return NextResponse.json({ error: "این رزرو لغو شده است" }, { status: 400 });
    }

    const rows: {
      id: number | null;
      bookingId: number;
      fullName: string;
      phone: string | null;
      age: number | null;
      gender: string | null;
      note: string | null;
      coverNumber: string | null;
      lockerNumber: string | null;
    }[] = [];

    const input = (body.attendees as unknown[]).slice(0, MAX_ATTENDEES);

    for (let i = 0; i < input.length; i++) {
      const raw = (input[i] ?? {}) as Record<string, unknown>;
      const n = i + 1;

      const rawId = Number(raw.id);
      const attendeeId = Number.isInteger(rawId) && rawId > 0 ? rawId : null;

      const fullName = String(raw.fullName ?? "").trim();
      const rawPhone = String(raw.phone ?? "").trim();
      const rawAge = String(raw.age ?? "").trim();
      const gender = String(raw.gender ?? "").trim();
      const note = String(raw.note ?? "").trim();
      const coverNumber = String(raw.coverNumber ?? "").trim();
      const lockerNumber = String(raw.lockerNumber ?? "").trim();

      // ردیف کاملاً خالی نادیده گرفته می‌شود
      if (!fullName && !rawPhone && !rawAge && !gender && !note && !coverNumber && !lockerNumber) continue;

      if (fullName.length < 2 || fullName.length > 100) {
        return NextResponse.json({ error: `نفر ${n}: نام را وارد کنید (حداقل ۲ و حداکثر ۱۰۰ کاراکتر)` }, { status: 400 });
      }

      let phone: string | null = null;
      if (rawPhone) {
        phone = parsePhone(rawPhone);
        if (phone === null) return NextResponse.json({ error: `نفر ${n}: ${PHONE_ERROR}` }, { status: 400 });
      }

      let age: number | null = null;
      if (rawAge) {
        age = Number(rawAge);
        if (!Number.isInteger(age) || age < 1 || age > 99) {
          return NextResponse.json({ error: `نفر ${n}: سن باید عددی بین ۱ تا ۹۹ باشد` }, { status: 400 });
        }
      }

      if (gender && gender !== "MALE" && gender !== "FEMALE") {
        return NextResponse.json({ error: `نفر ${n}: جنسیت معتبر نیست` }, { status: 400 });
      }

      if (note.length > 200) {
        return NextResponse.json({ error: `نفر ${n}: توضیحات حداکثر ۲۰۰ کاراکتر باشد` }, { status: 400 });
      }

      if (coverNumber.length > 20 || lockerNumber.length > 20) {
        return NextResponse.json({ error: `نفر ${n}: شماره کاور و کمد حداکثر ۲۰ کاراکتر باشد` }, { status: 400 });
      }

      rows.push({
        id: attendeeId,
        bookingId: id,
        fullName,
        phone,
        age,
        gender: gender || null,
        note: note || null,
        coverNumber: coverNumber || null,
        lockerNumber: lockerNumber || null,
      });
    }

    if (rows.length > booking.quantity) {
      return NextResponse.json(
        { error: `تعداد نفرات ثبت‌شده (${rows.length}) بیشتر از تعداد نفرات رزرو (${booking.quantity}) است` },
        { status: 400 }
      );
    }

    // ردیف‌های قبلی با شناسه به‌روزرسانی می‌شوند (تا نتیجه‌ی مراحل بازی از بین نرود)،
    // ردیف‌های جدید ساخته و ردیف‌های حذف‌شده پاک می‌شوند.
    const existingIds = new Set(booking.attendees.map((a) => a.id));
    const used = new Set<number>();
    const toUpdate: typeof rows = [];
    const toCreate: typeof rows = [];

    for (const row of rows) {
      if (row.id && existingIds.has(row.id) && !used.has(row.id)) {
        used.add(row.id);
        toUpdate.push(row);
      } else {
        toCreate.push(row);
      }
    }

    const toDelete = [...existingIds].filter((existing) => !used.has(existing));

    await prisma.$transaction([
      prisma.bookingAttendee.deleteMany({ where: { id: { in: toDelete }, bookingId: id } }),
      ...toUpdate.map((row) =>
        prisma.bookingAttendee.update({
          where: { id: row.id as number },
          data: {
            fullName: row.fullName,
            phone: row.phone,
            age: row.age,
            gender: row.gender,
            note: row.note,
            coverNumber: row.coverNumber,
            lockerNumber: row.lockerNumber,
          },
        })
      ),
      prisma.bookingAttendee.createMany({
        data: toCreate.map(({ id: _ignored, ...data }) => data), // eslint-disable-line @typescript-eslint/no-unused-vars
      }),
    ]);

    return NextResponse.json({ ok: true, count: rows.length });
  } catch (error) {
    console.error("ATTENDEES PUT ERROR:", error);
    return NextResponse.json({ error: "خطا در ذخیره اطلاعات نفرات" }, { status: 500 });
  }
}
