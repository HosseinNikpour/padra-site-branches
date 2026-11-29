import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { isValidDate } from "@/lib/availability";
import { holdingFilter } from "@/lib/booking";
import { bookingScope } from "@/lib/branch-scope";
import { bookingKind } from "@/lib/booking-view";
import { prisma } from "@/lib/prisma";

/**
 * GET /api/bookings/summary?from=YYYY-MM-DD&to=YYYY-MM-DD
 * خلاصه‌ی رزروهای فعال (قطعی یا در مهلت پرداخت) برای نمای ماهانه: به تفکیک روز، نوع و عنوان.
 */
export async function GET(request: Request) {
  try {
    const auth = await authorize("bookings.view");
    if (!auth.ok) return auth.response;

    const params = new URL(request.url).searchParams;
    const from = params.get("from");
    const to = params.get("to");

    if (!isValidDate(from) || !isValidDate(to)) {
      return NextResponse.json({ error: "بازه‌ی تاریخ نامعتبر است" }, { status: 400 });
    }

    const rows = await prisma.booking.findMany({
      where: {
        date: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) },
        // هر دو فیلتر OR دارند؛ پس با AND ترکیب می‌شوند
        AND: [holdingFilter(new Date()), bookingScope(auth.user.branchId)],
      },
      select: {
        date: true,
        quantity: true,
        gameId: true,
        eventId: true,
        birthdayData: true,
        game: { select: { name: true } },
        event: { select: { title: true } },
      },
      take: 5000,
    });

    const map = new Map<string, { date: string; kind: string; title: string; count: number; people: number }>();

    for (const row of rows) {
      const kind = bookingKind(row);
      const title = kind === "game" ? (row.game?.name ?? "بازی") : kind === "event" ? (row.event?.title ?? "ایونت") : kind === "camp" ? "اردو" : "تولد";
      const date = row.date.toISOString().slice(0, 10);
      const key = `${date}|${kind}|${title}`;
      const item = map.get(key) ?? { date, kind, title, count: 0, people: 0 };

      item.count += 1;
      item.people += row.quantity;
      map.set(key, item);
    }

    return NextResponse.json([...map.values()]);
  } catch (error) {
    console.error("BOOKINGS SUMMARY ERROR:", error);
    return NextResponse.json({ error: "خطا در دریافت خلاصه‌ی رزروها" }, { status: 500 });
  }
}
