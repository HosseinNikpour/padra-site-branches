import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { targetScope } from "@/lib/branch-scope";
import { prisma } from "@/lib/prisma";

/** فهرست همه‌ی بازی‌ها و ایونت‌ها با تنظیمات و قوانین هفتگی (برای پنل ادمین) */
export async function GET() {
  try {
    const auth = await authorize("schedules.view");
    if (!auth.ok) return auth.response;

    // کاربر شعبه‌دار فقط بازی‌ها و ایونت‌های شعبه‌ی خودش را می‌بیند
    const scope = targetScope(auth.user.branchId);

    const [games, events] = await Promise.all([
      prisma.game.findMany({
        where: scope,
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
        include: {
          rules: {
            where: { isActive: true },
            orderBy: [{ weekday: "asc" }, { startTime: "asc" }],
          },
        },
      }),
      prisma.event.findMany({
        where: scope,
        orderBy: { id: "asc" },
        include: {
          rules: {
            where: { isActive: true },
            orderBy: [{ weekday: "asc" }, { startTime: "asc" }],
          },
        },
      }),
    ]);

    // مدیر سیستم (بدون شعبه) می‌تواند بر اساس شعبه فیلتر کند
    const branchList = auth.user.branchId
      ? []
      : await prisma.branch.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }], select: { id: true, name: true } });

    const mapRules = (rules: {
      weekday: number; startTime: string; endTime: string;
      durationMinutes: number | null; gapMinutes: number | null;
      minPlayers: number | null; maxPlayers: number | null;
      capacity: number | null; price: number | null;
    }[]) => rules.map((rule) => ({
      weekday: rule.weekday, startTime: rule.startTime, endTime: rule.endTime,
      durationMinutes: rule.durationMinutes, gapMinutes: rule.gapMinutes,
      minPlayers: rule.minPlayers, maxPlayers: rule.maxPlayers,
      capacity: rule.capacity, price: rule.price,
    }));

    return NextResponse.json({
      branches: branchList,
      games: games.map((game) => ({
        type: "game" as const,
        id: game.id,
        branchId: game.branchId,
        allowDiscount: game.allowDiscount,
        name: game.name,
        isActive: game.isActive,
        settings: {
          durationMinutes: game.durationMinutes,
          gapMinutes: game.gapMinutes,
          minPlayers: game.minPlayers,
          maxPlayers: game.maxPlayers,
          capacity: game.maxPlayers,
          price: game.price,
        },
        rules: mapRules(game.rules),
      })),
      events: events.map((event) => ({
        type: "event" as const,
        id: event.id,
        branchId: event.branchId,
        allowDiscount: event.allowDiscount,
        name: event.title,
        isActive: event.isActive,
        settings: {
          durationMinutes: event.duration ?? 20,
          gapMinutes: event.gapMinutes,
          minPlayers: event.minPlayers,
          maxPlayers: event.capacity ?? 10,
          capacity: event.capacity ?? 10,
          price: event.price,
        },
        rules: mapRules(event.rules),
      })),
    });
  } catch (error) {
    console.error("AVAILABILITY LIST ERROR:", error);

    return NextResponse.json(
      { error: "خطا در دریافت زمان‌بندی‌ها" },
      { status: 500 }
    );
  }
}
