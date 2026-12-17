import { bizMinutes } from "@/lib/availability";

export type Booking = {
  id: number;
  kind: "game" | "event" | "birthday" | "camp";
  details?: string | null;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  customerName: string;
  customerPhone: string;
  quantity: number;
  amount: number;
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
  expiresAt: string | null;
  trackingCode: string | null;
  paymentRef: string | null;
  registered: boolean;
  source: "ONLINE" | "STAFF";
  note: string | null;
  createdByName: string | null;
  createdAt: string;
  branchName?: string | null;
  discountCode?: string | null;
  discountAmount?: number;
  discountPercent?: number;
  paidAmount: number;
  paymentMethod?: string | null;
  attendeesCount?: number;
  gameId?: number | null;
  eventId?: number | null;
  branchSlug?: string | null;
  birthdayData?: Record<string, unknown> | null;
};

export const KIND_LABEL: Record<Booking["kind"], string> = {
  game: "بازی",
  event: "ایونت",
  birthday: "تولد",
  camp: "اردو",
};

export const STATUS_LABEL: Record<Booking["status"], string> = {
  PENDING: "در انتظار پرداخت",
  CONFIRMED: "پرداخت‌شده",
  CANCELLED: "لغو شده",
};

export function formatDate(date: string) {
  return new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** نسخه‌ی کوتاه برای ردیف فهرست: «جمعه ۱۹ آذر» */
export function shortDate(date: string) {
  return new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    weekday: "short",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

/** سانس تمام شده است؟ (بر حسب «روز کاری»؛ ساعت‌های بعد از نیمه‌شب هنوز مال دیروز است) */
export function sessionEnded(b: Pick<Booking, "date" | "endTime">, today: { date: string; minutes: number }) {
  return b.date < today.date || (b.date === today.date && bizMinutes(b.endTime) <= today.minutes);
}

/**
 * تعداد نفراتی که نیامده‌اند: فقط رزرو قطعیِ بازی/ایونتِ تمام‌شده؛
 * هر نفرِ رزروشده که در صفحه‌ی «ثبت اطلاعات نفرات» ثبت ورود نشده باشد «نیامده» حساب می‌شود.
 */
export function noShowCount(b: Booking, today: { date: string; minutes: number }) {
  if (b.kind !== "game" && b.kind !== "event") return 0;
  if (b.status !== "CONFIRMED" || !sessionEnded(b, today)) return 0;
  return Math.max(b.quantity - (b.attendeesCount ?? 0), 0);
}
