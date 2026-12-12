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
