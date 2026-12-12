import type { Prisma } from "@prisma/client";
import { parsePaymentMethod } from "@/lib/payment-method";

import { dbDate, isValidDate } from "@/lib/availability";
import { BIRTHDAY_SLOTS, CHILD_AGE_LIMIT, birthdayLockKey, countBirthdays } from "@/lib/birthday";
import {
  BookingError,
  getSlots,
  holdingFilter,
  loadRules,
  loadTarget,
  lockKey,
  recordStatus,
  resolvePaidAmount,
  targetWhere,
} from "@/lib/booking";
import { bookingKind } from "@/lib/booking-view";
import { normalizeCode, resolveDiscount } from "@/lib/discount";
import { bookingScope } from "@/lib/branch-scope";
import { PHONE_ERROR, parsePhone } from "@/lib/phone";
import { prisma } from "@/lib/prisma";

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const has = (body: Record<string, unknown>, key: string) => body[key] !== undefined;
const int = (v: unknown) => (v === null || v === undefined || v === "" ? NaN : Number(v));
const fa = (n: number) => n.toLocaleString("fa-IR");

type Actor = { id: number; name: string; branchId: number | null };

/**
 * ویرایش رزرو توسط ادمین: مشخصات مشتری، تاریخ و ساعت، تعداد نفرات، مبلغ کل و مبلغ پرداخت‌شده.
 * وضعیت (تأیید/لغو) از مسیر جداگانه‌ی تغییر وضعیت انجام می‌شود. هر ویرایش در تاریخچه ثبت می‌شود.
 * ظرفیت نوبت بازی/ایونت بررسی می‌شود؛ با allowOverbook پرسنل می‌تواند بیشتر از ظرفیت هم ثبت کند.
 */
export async function editBooking(id: number, body: Record<string, unknown>, actor: Actor) {
  const booking = await prisma.booking.findFirst({ where: { id, ...bookingScope(actor.branchId) } });

  if (!booking) throw new BookingError(404, "رزرو پیدا نشد یا متعلق به شعبه‌ی شما نیست");

  const kind = bookingKind(booking);
  const allowOverbook = body.allowOverbook === true;
  const changes: string[] = [];
  const data: Prisma.BookingUncheckedUpdateInput = {};
  const currentDate = booking.date.toISOString().slice(0, 10);

  /* ---------- مشخصات مشتری ---------- */
  let customerName = booking.customerName;

  if (has(body, "customerName")) {
    customerName = String(body.customerName ?? "").trim();
    if (customerName.length < 2 || customerName.length > 100) throw new BookingError(400, "نام مشتری را وارد کنید");
    if (customerName !== booking.customerName) {
      data.customerName = customerName;
      changes.push("نام");
    }
  }

  if (has(body, "customerPhone")) {
    const raw = String(body.customerPhone ?? "").trim();
    const phone = raw ? parsePhone(raw) : "";

    if (phone === null) throw new BookingError(400, PHONE_ERROR);
    if (kind === "camp" && !phone) throw new BookingError(400, "تلفن تماس اردو را وارد کنید");
    if (phone !== booking.customerPhone) {
      data.customerPhone = phone;
      changes.push("موبایل");
    }
  }

  if (has(body, "note")) {
    const note = String(body.note ?? "").trim().slice(0, 500) || null;

    if (note !== (booking.note ?? null)) {
      data.note = note;
      changes.push("توضیحات");
    }
  }

  /* ---------- تاریخ و ساعت ---------- */
  const date = has(body, "date") ? body.date : currentDate;
  if (!isValidDate(date)) throw new BookingError(400, "تاریخ معتبر نیست");

  const startTime = has(body, "startTime") ? String(body.startTime) : booking.startTime;
  const dateChanged = date !== currentDate;
  const timeChanged = startTime !== booking.startTime;

  let quantity = booking.quantity;
  let endTime = booking.endTime;
  let capacityCheck: null | ((tx: Prisma.TransactionClient) => Promise<void>) = null;
  let birthdayData = (booking.birthdayData ?? null) as Record<string, unknown> | null;
  let birthdayChanged = false;

  if (kind === "game" || kind === "event") {
    if (has(body, "quantity")) {
      quantity = int(body.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) throw new BookingError(400, "تعداد نفرات معتبر نیست");
    }

    if (dateChanged || timeChanged || quantity !== booking.quantity) {
      const targetId = (booking.gameId ?? booking.eventId) as number;
      const target = await loadTarget(kind, targetId);

      if (!target) throw new BookingError(404, "بازی یا ایونت این رزرو پیدا نشد");

      const slot = (await getSlots(target, date, await loadRules(target))).find((s) => s.startTime === startTime);

      if (!slot && (dateChanged || timeChanged)) throw new BookingError(400, "این نوبت وجود ندارد");

      if (slot) {
        endTime = slot.endTime;

        if (booking.status !== "CANCELLED") {
          capacityCheck = async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockKey(target, date)})`;

            const others = await tx.booking.aggregate({
              where: { ...targetWhere(target), date: dbDate(date), startTime: slot.startTime, ...holdingFilter(new Date()), id: { not: id } },
              _sum: { quantity: true },
            });
            const remaining = slot.capacity - (others._sum.quantity ?? 0);

            if ((remaining < quantity || quantity > slot.maxPlayers) && !allowOverbook) {
              throw new BookingError(
                409,
                remaining < quantity
                  ? `ظرفیت باقی‌مانده‌ی این نوبت ${fa(Math.max(remaining, 0))} نفر است، ولی ${fa(quantity)} نفر ثبت می‌شود.`
                  : `تعداد نفرات (${fa(quantity)}) بیشتر از حداکثر مجاز این نوبت (${fa(slot.maxPlayers)} نفر) است.`,
                "OVER_CAPACITY"
              );
            }
          };
        }
      }

      data.date = dbDate(date);
      data.startTime = slot?.startTime ?? startTime;
      data.endTime = endTime;
    }
  } else if (kind === "birthday") {
    const bd = { ...(birthdayData ?? {}) } as Record<string, unknown>;
    const asNumber = (v: unknown) => (typeof v === "number" ? v : null);

    if (has(body, "childName")) {
      bd.childName = String(body.childName ?? "").trim().slice(0, 60);
      birthdayChanged = true;
    }
    if (has(body, "gender")) {
      if (body.gender !== "MALE" && body.gender !== "FEMALE") throw new BookingError(400, "جنسیت معتبر نیست");
      bd.gender = body.gender;
      birthdayChanged = true;
    }

    const countsTouched = ["age", "guests", "children", "companions"].some((k) => has(body, k));

    if (countsTouched) {
      const age = has(body, "age") ? int(body.age) : (asNumber(bd.age) ?? NaN);
      if (!Number.isInteger(age) || age < 1 || age > 99) throw new BookingError(400, "سن معتبر نیست");

      bd.age = age;

      if (age >= CHILD_AGE_LIMIT) {
        const guests = has(body, "guests") ? int(body.guests) : (asNumber(bd.guests) ?? asNumber(bd.children) ?? NaN);
        if (!Number.isInteger(guests) || guests < 1 || guests > 300) throw new BookingError(400, "تعداد مهمان معتبر نیست");

        bd.guests = guests;
        bd.children = null;
        bd.companions = null;
        quantity = guests;
      } else {
        const children = has(body, "children") ? int(body.children) : (asNumber(bd.children) ?? asNumber(bd.guests) ?? NaN);
        const companions = has(body, "companions") ? int(body.companions) : (asNumber(bd.companions) ?? 0);

        if (!Number.isInteger(children) || children < 1 || children > 300) throw new BookingError(400, "تعداد کودک معتبر نیست");
        if (!Number.isInteger(companions) || companions < 0 || companions > 300) throw new BookingError(400, "تعداد همراه معتبر نیست");

        bd.guests = null;
        bd.children = children;
        bd.companions = companions;
        quantity = children + companions;
      }
      birthdayChanged = true;
    }

    if (dateChanged || timeChanged) {
      const slot = BIRTHDAY_SLOTS.find((s) => s.startTime === startTime);

      if (!slot) throw new BookingError(400, "ساعت تولد معتبر نیست");
      if (!booking.branchId) throw new BookingError(400, "شعبه‌ی این رزرو مشخص نیست");

      const branchId = booking.branchId;
      const branch = await prisma.branch.findUnique({ where: { id: branchId }, select: { birthdayRooms: true } });
      const rooms = Math.max(1, branch?.birthdayRooms ?? 1);

      endTime = slot.endTime;
      data.date = dbDate(date);
      data.startTime = slot.startTime;
      data.endTime = slot.endTime;

      if (booking.status !== "CANCELLED") {
        capacityCheck = async (tx) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(${birthdayLockKey(branchId, date)})`;

          if ((await countBirthdays(tx, branchId, dbDate(date), slot.startTime, id)) >= rooms) {
            throw new BookingError(409, "این سانس تولد برای شعبه پر است");
          }
        };
      }
    }

    birthdayData = bd;
  } else {
    // اردو: تاریخ و یک ساعت آزاد، بدون ظرفیت
    const bd = { ...(birthdayData ?? {}) } as Record<string, unknown>;

    if (has(body, "people") || has(body, "quantity")) {
      const people = int(has(body, "people") ? body.people : body.quantity);
      if (!Number.isInteger(people) || people < 1 || people > 1000) throw new BookingError(400, "تعداد نفرات معتبر نیست");

      quantity = people;
      bd.people = people;
      birthdayChanged = true;
    }
    if (customerName !== booking.customerName) {
      bd.coordinator = customerName;
      birthdayChanged = true;
    }
    if (dateChanged || timeChanged) {
      if (!HHMM.test(startTime)) throw new BookingError(400, "ساعت معتبر نیست");

      endTime = startTime; // اردو فقط یک ساعت دارد
      data.date = dbDate(date);
      data.startTime = startTime;
      data.endTime = startTime;
    }

    birthdayData = bd;
  }

  if (dateChanged) changes.push("تاریخ");
  if (timeChanged) changes.push("ساعت");

  if (quantity !== booking.quantity) {
    data.quantity = quantity;
    changes.push("تعداد نفرات");
  }
  if (birthdayChanged && birthdayData) data.birthdayData = birthdayData as Prisma.InputJsonValue;

  /* ---------- مبلغ‌ها ---------- */
  let amount = booking.amount;

  if (has(body, "amount")) {
    amount = int(body.amount);
    if (!Number.isInteger(amount) || amount < 0 || amount > 10_000_000_000) throw new BookingError(400, "مبلغ کل معتبر نیست");
  }

  const paid = resolvePaidAmount(has(body, "paidAmount") ? int(body.paidAmount) : booking.paidAmount, amount);

  if (amount !== booking.amount) {
    data.amount = amount;
    changes.push("مبلغ کل");
  }
  // تخفیف: درصد دستی، کد تخفیف و مبلغ تخفیف (= مبلغ بدون تخفیف − مبلغ کل)
  if (has(body, "discountPercent")) {
    const pct = int(body.discountPercent);
    if (!Number.isInteger(pct) || pct < 0 || pct > 100) throw new BookingError(400, "درصد تخفیف باید بین ۰ تا ۱۰۰ باشد");
    if (pct !== booking.discountPercent) {
      data.discountPercent = pct;
      changes.push("درصد تخفیف");
    }
  }

  if (has(body, "discountCode")) {
    const code = normalizeCode(body.discountCode);

    if (!code) {
      if (booking.discountCodeId || booking.discountCode) {
        data.discountCodeId = null;
        data.discountCode = null;
        changes.push("کد تخفیف");
      }
    } else if (code !== booking.discountCode) {
      const applied = await resolveDiscount(prisma, { code, kind, amount: Number(body.codeBase) || amount, branchId: booking.branchId });

      data.discountCodeId = applied.row.id;
      data.discountCode = applied.code;
      changes.push("کد تخفیف");
    }
  }

  if (has(body, "listAmount")) {
    const list = int(body.listAmount);
    if (Number.isInteger(list) && list >= 0) {
      const off = Math.max(list - amount, 0);
      if (off !== booking.discountAmount) data.discountAmount = off;
    }
  }

  if (paid !== booking.paidAmount) {
    data.paidAmount = paid;
    changes.push("مبلغ پرداخت‌شده");
  }

  if (has(body, "paymentMethod")) {
    const method = parsePaymentMethod(body.paymentMethod);
    if (method !== booking.paymentMethod) {
      data.paymentMethod = method;
      changes.push("نوع پرداخت");
    }
  }

  if (changes.length === 0) return booking;

  return prisma.$transaction(
    async (tx) => {
      if (capacityCheck) await capacityCheck(tx);

      const updated = await tx.booking.update({ where: { id }, data });

      await recordStatus(tx, id, booking.status, booking.status, "ADMIN", {
        actorId: actor.id,
        note: `ویرایش رزرو توسط ${actor.name}: ${changes.join("، ")}`,
      });

      return updated;
    },
    { timeout: 10_000 }
  );
}
