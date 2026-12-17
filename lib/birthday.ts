import type { Prisma } from "@prisma/client";
import { parsePaymentMethod } from "@/lib/payment-method";

import { dbDate, isValidDate, nowInTehran, timeToMinutes } from "@/lib/availability";
import { BookingError, HOLD_MINUTES, generateTrackingCode, holdingFilter, recordStatus, resolvePaidAmount, resolvePercent } from "@/lib/booking";
import { CHILD_AGE_LIMIT, countsFor, lineAmount, modeOf, type Counts, type PricingMode } from "@/lib/birthday-pricing";
import { discountData, ensureUsesLeft, resolveDiscount } from "@/lib/discount";
import { prisma } from "@/lib/prisma";

/** سانس‌های تولد: ۲ ساعته، از ۱۱ صبح تا ۱۱ شب */
export const BIRTHDAY_SLOTS = [
  { startTime: "11:00", endTime: "13:00" },
  { startTime: "13:00", endTime: "15:00" },
  { startTime: "15:00", endTime: "17:00" },
  { startTime: "17:00", endTime: "19:00" },
  { startTime: "19:00", endTime: "21:00" },
  { startTime: "21:00", endTime: "23:00" },
] as const;

/** رزرو تولد تا این تعداد روز آینده باز است */
export const BIRTHDAY_WINDOW_DAYS = 90;

export { CHILD_AGE_LIMIT };

export const KINDS = ["GAME", "CONTENT", "CAKE", "EXTRA"] as const;
export type PackageKind = (typeof KINDS)[number];

export function birthdayLockKey(branchId: number, date: string) {
  const dayNumber = Math.floor(dbDate(date).getTime() / 86_400_000);
  return (3 * 10_000_000 + branchId) * 100_000 + dayNumber;
}

type Db = Pick<Prisma.TransactionClient, "booking">;

/** تعداد تولدهای فعال (قطعی یا در مهلت پرداخت) یک شعبه در یک سانس */
export async function countBirthdays(db: Db, branchId: number, date: Date, startTime: string, excludeId?: number) {
  return db.booking.count({
    where: {
      branchId,
      birthdayPackageId: { not: null },
      date,
      startTime,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      ...holdingFilter(new Date()),
    },
  });
}

/** وضعیت سانس‌های یک روز برای یک شعبه */
export async function birthdaySlots(db: Db, branch: { id: number; birthdayRooms: number }, date: string) {
  if (!isValidDate(date)) return [];

  const today = nowInTehran();
  const day = dbDate(date);

  const rows = await db.booking.groupBy({
    by: ["startTime"],
    where: { branchId: branch.id, birthdayPackageId: { not: null }, date: day, ...holdingFilter(new Date()) },
    _count: { _all: true },
  });
  const taken = new Map(rows.map((r) => [r.startTime, r._count._all]));

  return BIRTHDAY_SLOTS.map((slot) => {
    const past = date < today.date || (date === today.date && timeToMinutes(slot.startTime) <= today.minutes);
    const full = (taken.get(slot.startTime) ?? 0) >= Math.max(1, branch.birthdayRooms);

    return { ...slot, status: past ? "past" : full ? "full" : "available" } as const;
  });
}

/* ---------- ساخت رزرو تولد ---------- */


type Priced = { id: number; name: string; price: number };

export type BirthdayBookingInput = {
  branch: { id: number; name: string; birthdayRooms: number };
  date: string;
  startTime: string;
  childName: string;
  age: number;
  gender: "MALE" | "FEMALE";
  guests: number | null;
  children: number | null;
  companions: number | null;
  game: Priced & { items: string | null; durationMinutes: number | null };
  content: Priced | null;
  cake: Priced | null;
  extras: (Priced & { pricingMode: string })[];
  customerName: string;
  customerPhone: string;
  userId: number | null;
  discountCode?: string | null;
  discountPercent?: number | null;
  paidAmount?: number | null;
  paymentMethod?: string | null;
  /** ثبت حضوری توسط پرسنل: بدون پرداخت و بلافاصله قطعی */
  staff?: { id: number; name: string; note: string | null };
};

type AmountInput = Pick<BirthdayBookingInput, "game" | "content" | "cake" | "extras">;

function computeAmounts(counts: Counts, input: AmountInput) {
  const game = lineAmount(input.game.price, modeOf("GAME"), counts);
  const content = input.content ? lineAmount(input.content.price, modeOf("CONTENT"), counts) : 0;
  const cake = input.cake ? lineAmount(input.cake.price, modeOf("CAKE"), counts) : 0;
  const extras = input.extras.map((e) => ({
    id: e.id,
    name: e.name,
    mode: modeOf("EXTRA", e.pricingMode) as PricingMode,
    amount: lineAmount(e.price, modeOf("EXTRA", e.pricingMode), counts),
  }));
  const total = game + content + cake + extras.reduce((sum, e) => sum + e.amount, 0);

  return { counts, game, content, cake, extras, total };
}

/** مبلغ هر بخش؛ سرور همیشه خودش حساب می‌کند و عدد مرورگر را قبول نمی‌کند. */
export function birthdayAmounts(input: Pick<BirthdayBookingInput, "age" | "guests" | "children" | "companions" | "game" | "content" | "cake" | "extras">) {
  return computeAmounts(countsFor(input.age, input.guests ?? 0, input.children ?? 0, input.companions ?? 0), input);
}

/** اردو: همه‌ی نفرات «کودک/مهمان» حساب می‌شوند و همراه و کیک ندارد */
export function campAmounts(people: number, input: Pick<AmountInput, "game" | "content" | "extras">) {
  return computeAmounts({ children: people, companions: 0, all: people }, { ...input, cake: null });
}

export async function createBirthdayBooking(input: BirthdayBookingInput) {
  const slot = BIRTHDAY_SLOTS.find((s) => s.startTime === input.startTime);
  if (!slot) throw new BookingError(400, "ساعت انتخاب‌شده معتبر نیست");

  const today = nowInTehran();
  if (!isValidDate(input.date) || (!input.staff && input.date < today.date)) throw new BookingError(400, "تاریخ معتبر نیست");
  if (!input.staff && input.date === today.date && timeToMinutes(slot.startTime) <= today.minutes) {
    throw new BookingError(400, "زمان این سانس گذشته است");
  }
  const last = new Date(dbDate(today.date).getTime() + (input.staff ? 365 : BIRTHDAY_WINDOW_DAYS) * 86_400_000);
  if (dbDate(input.date) > last) throw new BookingError(400, `رزرو تولد فقط تا ${BIRTHDAY_WINDOW_DAYS} روز آینده امکان‌پذیر است`);

  const amounts = birthdayAmounts(input);

  if (input.extras.some((e) => modeOf("EXTRA", e.pricingMode) === "PER_COMPANION") && amounts.counts.companions < 1) {
    throw new BookingError(400, "خدماتِ ویژه‌ی همراهان فقط وقتی انتخاب می‌شود که تعداد همراه حداقل ۱ باشد");
  }

  const quantity = amounts.counts.all;
  const now = new Date();

  const pct = input.staff ? resolvePercent(input.discountPercent) : 0;
  const afterPercent = amounts.total - Math.floor((amounts.total * pct) / 100);
  const applied = input.discountCode
    ? await resolveDiscount(prisma, { code: input.discountCode, kind: "birthday", amount: afterPercent, branchId: input.branch.id })
    : null;
  const finalAmount = applied ? applied.final : afterPercent;

  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${birthdayLockKey(input.branch.id, input.date)})`;

      if (applied) await ensureUsesLeft(tx, applied.row);

      const used = await countBirthdays(tx, input.branch.id, dbDate(input.date), slot.startTime);
      if (used >= Math.max(1, input.branch.birthdayRooms)) {
        throw new BookingError(409, "این سانس همین الان رزرو شد. لطفاً ساعت دیگری انتخاب کنید");
      }

      const created = await tx.booking.create({
        data: {
          branchId: input.branch.id,
          birthdayPackageId: input.game.id,
          date: dbDate(input.date),
          startTime: slot.startTime,
          endTime: slot.endTime,
          userId: input.userId,
          customerName: input.customerName,
          customerPhone: input.customerPhone,
          quantity,
          amount: finalAmount,
          ...discountData(applied),
          discountAmount: amounts.total - finalAmount,
          discountPercent: pct,
          ...(input.staff
            ? {
                // پرداخت آنلاین ندارد: بلافاصله قطعی می‌شود
                status: "CONFIRMED",
                expiresAt: null,
                trackingCode: generateTrackingCode(),
                source: "STAFF",
                note: input.staff.note,
                createdById: input.staff.id,
                createdByName: input.staff.name,
                smsSentAt: now,
                paidAmount: resolvePaidAmount(input.paidAmount, finalAmount),
                paymentMethod: parsePaymentMethod(input.paymentMethod),
              }
            : {
                status: "PENDING",
                expiresAt: new Date(now.getTime() + HOLD_MINUTES * 60_000),
              }),
          birthdayData: {
            branchName: input.branch.name,
            childName: input.childName,
            age: input.age,
            gender: input.gender,
            guests: input.guests,
            children: input.children,
            companions: input.companions,
            packageName: input.game.name,
            packageItems: input.game.items,
            packageDuration: input.game.durationMinutes,
            packageUnitPrice: input.game.price,
            packageAmount: amounts.game,
            contentName: input.content?.name ?? null,
            contentAmount: amounts.content,
            cakeName: input.cake?.name ?? null,
            cakeUnitPrice: input.cake?.price ?? null,
            cakeAmount: amounts.cake,
            extras: amounts.extras.map((e) => ({ name: e.name, amount: e.amount })),
          },
        },
      });

      await recordStatus(
        tx,
        created.id,
        null,
        input.staff ? "CONFIRMED" : "PENDING",
        input.staff ? "ADMIN" : input.userId ? "CUSTOMER" : "SYSTEM",
        input.staff
          ? { actorId: input.staff.id, note: input.staff.note ? `ثبت حضوری: ${input.staff.note}` : "ثبت حضوری" }
          : { actorId: input.userId }
      );

      return created;
    },
    { timeout: 10_000 }
  );
}


/* ---------- اردو (ثبت توسط پرسنل) ---------- */

export type CampBookingInput = {
  branch: { id: number; name: string };
  date: string;
  startTime: string;
  endTime: string;
  people: number;
  coordinator: string;
  phone: string;
  game: Priced & { items: string | null; durationMinutes: number | null };
  content: Priced | null;
  extras: (Priced & { pricingMode: string })[];
  note: string | null;
  discountCode?: string | null;
  discountPercent?: number | null;
  paidAmount?: number | null;
  paymentMethod?: string | null;
  staff: { id: number; name: string };
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** اردو: تاریخ و ساعت آزاد، بدون ظرفیت سالن؛ با پکیج تولد، تولید محتوا و خدمات اضافه. */
export async function createCampBooking(input: CampBookingInput) {
  if (!isValidDate(input.date) || (!input.staff && input.date < nowInTehran().date)) throw new BookingError(400, "تاریخ معتبر نیست");
  if (!HHMM.test(input.startTime) || !HHMM.test(input.endTime) || timeToMinutes(input.endTime) < timeToMinutes(input.startTime)) {
    throw new BookingError(400, "ساعت معتبر نیست");
  }
  if (!Number.isInteger(input.people) || input.people < 1 || input.people > 1000) throw new BookingError(400, "تعداد نفرات معتبر نیست");
  if (input.extras.some((e) => modeOf("EXTRA", e.pricingMode) === "PER_COMPANION")) {
    throw new BookingError(400, "خدماتِ ویژه‌ی همراهان برای اردو قابل انتخاب نیست");
  }

  const amounts = campAmounts(input.people, input);
  const now = new Date();

  const pct = true ? resolvePercent(input.discountPercent) : 0;
  const afterPercent = amounts.total - Math.floor((amounts.total * pct) / 100);
  const applied = input.discountCode
    ? await resolveDiscount(prisma, { code: input.discountCode, kind: "camp", amount: afterPercent, branchId: input.branch.id })
    : null;
  const finalAmount = applied ? applied.final : afterPercent;

  return prisma.$transaction(async (tx) => {
    if (applied) await ensureUsesLeft(tx, applied.row);

    const created = await tx.booking.create({
      data: {
        branchId: input.branch.id,
        date: dbDate(input.date),
        startTime: input.startTime,
        endTime: input.endTime,
        customerName: input.coordinator,
        customerPhone: input.phone,
        quantity: input.people,
        amount: finalAmount,
        ...discountData(applied),
          discountAmount: amounts.total - finalAmount,
          discountPercent: pct,
        status: "CONFIRMED",
        expiresAt: null,
        trackingCode: generateTrackingCode(),
        source: "STAFF",
        note: input.note,
        createdById: input.staff.id,
        createdByName: input.staff.name,
        smsSentAt: now,
        paidAmount: resolvePaidAmount(input.paidAmount, finalAmount),
        paymentMethod: parsePaymentMethod(input.paymentMethod),
        birthdayData: {
          type: "CAMP",
          branchName: input.branch.name,
          coordinator: input.coordinator,
          people: input.people,
          packageName: input.game.name,
          packageItems: input.game.items,
          packageDuration: input.game.durationMinutes,
          packageUnitPrice: input.game.price,
          packageAmount: amounts.game,
          contentName: input.content?.name ?? null,
          contentAmount: amounts.content,
          extras: amounts.extras.map((e) => ({ name: e.name, amount: e.amount })),
        },
      },
    });

    await recordStatus(tx, created.id, null, "CONFIRMED", "ADMIN", {
      actorId: input.staff.id,
      note: input.note ? `ثبت اردو: ${input.note}` : "ثبت اردو",
    });

    return created;
  });
}
