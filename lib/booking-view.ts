import { paymentUrlFor } from "@/lib/zarinpal";

type PartyData = {
  type?: string;
  childName?: string;
  age?: number;
  guests?: number | null;
  children?: number | null;
  companions?: number | null;
  people?: number;
  coordinator?: string;
  packageName?: string;
  branchName?: string;
  contentName?: string | null;
  cakeName?: string | null;
  extras?: { name: string }[];
};

/** نوع رزرو: بازی، ایونت، تولد یا اردو */
export function bookingKind(booking: { gameId: number | null; eventId?: number | null; birthdayData?: unknown }) {
  if (booking.gameId) return "game" as const;
  if (booking.eventId) return "event" as const;

  return (booking.birthdayData as PartyData | null)?.type === "CAMP" ? ("camp" as const) : ("birthday" as const);
}

/** عنوان رزرو تولد/اردو برای نمایش */
export function birthdayTitle(data: unknown) {
  const d = (data ?? {}) as PartyData;

  if (d.type === "CAMP") return d.coordinator ? `اردو — ${d.coordinator}` : "اردو";

  return d.childName ? `تولد ${d.childName}${d.age ? ` (${d.age} ساله)` : ""}` : "تولد";
}

/** خلاصه‌ی جزئیات تولد/اردو برای لیست مدیریت */
export function birthdayDetails(data: unknown) {
  const d = (data ?? {}) as PartyData;
  const people =
    d.type === "CAMP"
      ? `${d.people ?? 0} نفر`
      : d.guests
        ? `${d.guests} مهمان`
        : `${d.children ?? 0} کودک + ${d.companions ?? 0} همراه`;

  return [
    d.branchName,
    people,
    d.packageName ? `پکیج: ${d.packageName}` : null,
    d.contentName ? `محتوا: ${d.contentName}` : null,
    d.cakeName ? `کیک: ${d.cakeName}` : null,
    d.extras?.length ? `خدمات: ${d.extras.map((e) => e.name).join("، ")}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

type BookingRow = {
  id: number;
  gameId: number | null;
  eventId?: number | null;
  birthdayData?: unknown;
  date: Date;
  startTime: string;
  endTime: string;
  quantity: number;
  amount: number;
  status: string;
  trackingCode: string | null;
  paymentAuthority: string | null;
  paymentRef: string | null;
  paidAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  game?: { name: string } | null;
  event?: { title: string } | null;
};

/** نمای عمومی رزرو برای مشتری (بدون اطلاعات داخلی) */
export function toCustomerBooking(booking: BookingRow) {
  const now = Date.now();
  const pending = booking.status === "PENDING";
  const expired = pending && (!booking.expiresAt || booking.expiresAt.getTime() <= now);

  return {
    id: booking.id,
    kind: bookingKind(booking),
    title: booking.game?.name ?? booking.event?.title ?? birthdayTitle(booking.birthdayData),
    date: booking.date.toISOString().slice(0, 10),
    startTime: booking.startTime,
    endTime: booking.endTime,
    quantity: booking.quantity,
    amount: booking.amount,
    // PENDING منقضی‌شده برای کاربر «منقضی» است
    status: expired ? "EXPIRED" : booking.status,
    trackingCode: booking.trackingCode,
    paidAt: booking.paidAt,
    createdAt: booking.createdAt,
    // رزرو پرداخت‌نشده‌ی در مهلت را مشتری می‌تواند خودش لغو کند
    canCancel: pending && !expired,
    // ادامه‌ی پرداخت برای رزروی که هنوز مهلت دارد
    payUrl:
      pending && !expired && booking.paymentAuthority
        ? paymentUrlFor(booking.paymentAuthority)
        : null,
  };
}
