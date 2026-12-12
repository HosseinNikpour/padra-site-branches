import { isValidDate } from "@/lib/availability";
import { CHILD_AGE_LIMIT, createBirthdayBooking, createCampBooking } from "@/lib/birthday";
import { BookingError } from "@/lib/booking";
import { PHONE_ERROR, parsePhone } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { parsePaymentMethod } from "@/lib/payment-method";

const int = (v: unknown) => (v === null || v === undefined || v === "" ? NaN : Number(v));

/** ثبت حضوری تولد یا اردو توسط پرسنل (بدون پرداخت آنلاین؛ بلافاصله قطعی می‌شود) */
export async function createStaffParty(
  body: Record<string, unknown>,
  staff: { id: number; name: string },
  branch: { id: number; name: string; birthdayRooms: number }
) {
  const camp = body.type === "camp";

  if (!isValidDate(body.date)) throw new BookingError(400, "تاریخ را انتخاب کنید");
  const date = body.date as string;

  const note = String(body.note ?? "").trim();
  if (note.length > 500) throw new BookingError(400, "توضیحات حداکثر ۵۰۰ کاراکتر باشد");

  const inBranch = { isActive: true, OR: [{ branchId: null }, { branchId: branch.id }] };
  const game = await prisma.birthdayPackage.findFirst({ where: { id: int(body.packageId) || -1, kind: "GAME", ...inBranch } });
  if (!game) throw new BookingError(400, "پکیج را انتخاب کنید");

  const content = body.contentId
    ? await prisma.birthdayPackage.findFirst({ where: { id: int(body.contentId) || -1, kind: "CONTENT", ...inBranch } })
    : null;
  if (body.contentId && !content) throw new BookingError(400, "پکیج تولید محتوا معتبر نیست");

  const rawExtras: unknown[] = Array.isArray(body.extraIds) ? body.extraIds.slice(0, 20) : [];
  const extraIds = [...new Set(rawExtras.map((v) => Number(v)).filter((v) => Number.isInteger(v)))];
  const extras = extraIds.length ? await prisma.birthdayPackage.findMany({ where: { id: { in: extraIds }, kind: "EXTRA", ...inBranch } }) : [];
  if (extras.length !== extraIds.length) throw new BookingError(400, "یکی از خدمات اضافه معتبر نیست");

  const discountCode = String(body.discountCode ?? "").trim() || null;
  const discountPercent = body.discountPercent === undefined || body.discountPercent === null || body.discountPercent === "" ? null : Number(body.discountPercent);
  const paidAmount = body.paidAmount === undefined || body.paidAmount === null || body.paidAmount === "" ? null : Number(body.paidAmount);

  const paymentMethod = parsePaymentMethod(body.paymentMethod);

  const rawPhone = String(body.customerPhone ?? "").trim();
  const phone = rawPhone ? parsePhone(rawPhone) : "";
  if (phone === null) throw new BookingError(400, `${PHONE_ERROR} — یا خالی بگذارید`);

  const name = String(body.customerName ?? "").trim().slice(0, 100);

  if (name.length < 2) throw new BookingError(400, camp ? "نام هماهنگ‌کننده را وارد کنید" : "نام مشتری را وارد کنید");

  if (camp) {
    if (!phone) throw new BookingError(400, "تلفن تماس هماهنگ‌کننده را وارد کنید");

    const booking = await createCampBooking({
      branch,
      date,
      startTime: String(body.startTime ?? ""),
      endTime: String(body.startTime ?? ""), // اردو فقط یک ساعت دارد
      people: int(body.people),
      coordinator: name,
      phone,
      game,
      content,
      extras,
      note: note || null,
      discountCode,
      discountPercent,
      paidAmount,
      paymentMethod,
      staff,
    });

    return { id: booking.id, trackingCode: booking.trackingCode, amount: booking.amount };
  }

  // نام فرد متولد اختیاری است
  const childName = String(body.childName ?? "").trim().slice(0, 60);

  const age = int(body.age);
  if (!Number.isInteger(age) || age < 1 || age > 99) throw new BookingError(400, "سن فرد متولد معتبر نیست");
  if (body.gender !== "MALE" && body.gender !== "FEMALE") throw new BookingError(400, "جنسیت را انتخاب کنید");

  let guests: number | null = null;
  let children: number | null = null;
  let companions: number | null = null;

  if (age >= CHILD_AGE_LIMIT) {
    guests = int(body.guests);
    if (!Number.isInteger(guests) || guests < 1 || guests > 300) throw new BookingError(400, "تعداد مهمان معتبر نیست");
  } else {
    children = int(body.children);
    companions = int(body.companions);
    if (!Number.isInteger(children) || children < 1 || children > 300) throw new BookingError(400, "تعداد کودک معتبر نیست");
    if (!Number.isInteger(companions) || companions < 0 || companions > 300) throw new BookingError(400, "تعداد همراه معتبر نیست");
  }

  const cake = body.cakeId
    ? await prisma.birthdayPackage.findFirst({ where: { id: int(body.cakeId) || -1, kind: "CAKE", ...inBranch } })
    : null;
  if (body.cakeId && !cake) throw new BookingError(400, "سرویس کیک معتبر نیست");

  const booking = await createBirthdayBooking({
    branch,
    date,
    startTime: String(body.startTime ?? ""),
    childName,
    age,
    gender: body.gender as "MALE" | "FEMALE",
    guests,
    children,
    companions,
    game,
    content,
    cake,
    extras,
    customerName: name,
    customerPhone: phone,
    userId: null,
    discountCode,
    discountPercent,
    paidAmount,
    paymentMethod,
    staff: { ...staff, note: note || null },
  });

  return { id: booking.id, trackingCode: booking.trackingCode, amount: booking.amount };
}
