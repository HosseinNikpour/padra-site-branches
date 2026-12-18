import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { dbDate, isValidDate } from "@/lib/availability";
import { bookingScope } from "@/lib/branch-scope";
import { GAME_ROUNDS, serializeRounds, parseRounds } from "@/lib/game-rounds";
import { prisma } from "@/lib/prisma";

const READ = ["bookings.view", "bookings.create", "bookings.manage"];
const WRITE = ["bookings.create", "bookings.manage"];
const TIME_RE = /^\d{2}:\d{2}$/;

/**
 * نتایج مراحل بازی یک سانس
 *  GET ?date=YYYY-MM-DD                                   → سانس‌های دارای رزرو آن روز
 *  GET ?date=…&type=game|event&id=…&startTime=HH:MM        → بازیکنان آن سانس (نفرات ثبت‌شده‌ی همه‌ی رزروها)
 *  PUT { results: [{ id, rounds }] }                       → ذخیره‌ی نتیجه‌ی مراحل هر بازیکن
 */
export async function GET(request: Request) {
  try {
    const auth = await authorize(READ);
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    const date = url.searchParams.get("date") ?? "";
    if (!isValidDate(date)) return NextResponse.json({ error: "تاریخ معتبر نیست" }, { status: 400 });

    const scope = bookingScope(auth.user.branchId);
    const type = url.searchParams.get("type");

    // ── بازیکنان یک سانس ───────────────────────────────
    if (type) {
      const id = Number(url.searchParams.get("id"));
      const startTime = url.searchParams.get("startTime") ?? "";

      if ((type !== "game" && type !== "event") || !Number.isInteger(id) || !TIME_RE.test(startTime)) {
        return NextResponse.json({ error: "سانس معتبر نیست" }, { status: 400 });
      }

      const bookings = await prisma.booking.findMany({
        where: {
          date: dbDate(date),
          status: "CONFIRMED",
          startTime,
          ...(type === "game" ? { gameId: id } : { eventId: id }),
          ...scope,
        },
        select: {
          id: true,
          customerName: true,
          quantity: true,
          attendees: {
            orderBy: { id: "asc" },
            select: { id: true, fullName: true, coverNumber: true, lockerNumber: true, note: true, roundResults: true },
          },
        },
      });

      return NextResponse.json({
        rounds: GAME_ROUNDS,
        totalBooked: bookings.reduce((sum, b) => sum + b.quantity, 0),
        players: bookings.flatMap((b) =>
          b.attendees.map((a) => ({
            id: a.id,
            fullName: a.fullName,
            coverNumber: a.coverNumber ?? "",
            lockerNumber: a.lockerNumber ?? "",
            note: a.note ?? "",
            rounds: serializeRounds(parseRounds(a.roundResults)),
            bookingId: b.id,
            customerName: b.customerName,
          }))
        ),
      });
    }

    // ── فهرست سانس‌های آن روز ──────────────────────────
    const bookings = await prisma.booking.findMany({
      where: {
        date: dbDate(date),
        status: "CONFIRMED",
        OR: [{ gameId: { not: null } }, { eventId: { not: null } }],
        AND: [scope],
      },
      select: {
        gameId: true,
        eventId: true,
        startTime: true,
        endTime: true,
        quantity: true,
        game: { select: { name: true } },
        event: { select: { title: true } },
        _count: { select: { attendees: true } },
      },
    });

    const map = new Map<
      string,
      { type: "game" | "event"; id: number; title: string; startTime: string; endTime: string; bookings: number; people: number; registered: number }
    >();

    for (const b of bookings) {
      const kind = b.gameId ? "game" : "event";
      const targetId = (b.gameId ?? b.eventId) as number;
      const key = `${kind}:${targetId}:${b.startTime}`;

      const entry = map.get(key) ?? {
        type: kind,
        id: targetId,
        title: b.game?.name ?? b.event?.title ?? "",
        startTime: b.startTime,
        endTime: b.endTime,
        bookings: 0,
        people: 0,
        registered: 0,
      };

      entry.bookings += 1;
      entry.people += b.quantity;
      entry.registered += b._count.attendees;
      map.set(key, entry);
    }

    const sessions = [...map.values()].sort(
      (a, b) => a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title, "fa")
    );

    return NextResponse.json({ sessions });
  } catch (error) {
    console.error("SESSION ROUNDS GET ERROR:", error);
    return NextResponse.json({ error: "خطا در دریافت اطلاعات سانس" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await authorize(WRITE);
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    if (!body || !Array.isArray(body.results)) {
      return NextResponse.json({ error: "اطلاعات نامعتبر است" }, { status: 400 });
    }

    const results = (body.results as { id?: unknown; rounds?: unknown }[])
      .slice(0, 500)
      .map((r) => ({ id: Number(r.id), rounds: serializeRounds(parseRounds(String(r.rounds ?? ""))) }))
      .filter((r) => Number.isInteger(r.id) && r.id > 0);

    if (!results.length) return NextResponse.json({ ok: true, count: 0 });

    // فقط بازیکنانِ رزروهای قابل‌دسترسی برای این کاربر
    const allowed = await prisma.bookingAttendee.findMany({
      where: { id: { in: results.map((r) => r.id) }, booking: { ...bookingScope(auth.user.branchId) } },
      select: { id: true },
    });
    const allowedIds = new Set(allowed.map((a) => a.id));

    if (results.some((r) => !allowedIds.has(r.id))) {
      return NextResponse.json({ error: "برخی بازیکنان پیدا نشدند یا متعلق به شعبه‌ی شما نیستند" }, { status: 404 });
    }

    await prisma.$transaction(
      results.map((r) =>
        prisma.bookingAttendee.update({ where: { id: r.id }, data: { roundResults: r.rounds === "-----" ? null : r.rounds } })
      )
    );

    return NextResponse.json({ ok: true, count: results.length });
  } catch (error) {
    console.error("SESSION ROUNDS PUT ERROR:", error);
    return NextResponse.json({ error: "خطا در ذخیره نتایج" }, { status: 500 });
  }
}
