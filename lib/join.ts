/** درخواست همگروهی (مثلاً لیزرتگ برای کسانی که ۱۰ نفر نیستند): مقادیر مشترک بین فرم، سرور و پنل مدیریت. */

export const ACTIVITY = "لیزرتگ";
export const MAX_PARTY = 10;

export const DAYS = [
  ["sat", "شنبه"],
  ["sun", "یکشنبه"],
  ["mon", "دوشنبه"],
  ["tue", "سه‌شنبه"],
  ["wed", "چهارشنبه"],
  ["thu", "پنجشنبه"],
  ["fri", "جمعه"],
] as const;

export const BANDS = [
  ["11-14", "۱۱ تا ۱۴"],
  ["14-17", "۱۴ تا ۱۷"],
  ["17-20", "۱۷ تا ۲۰"],
  ["20-23", "۲۰ تا ۲۳"],
] as const;

export const GROUP_TYPES: Record<string, string> = {
  BOY: "پسر",
  GIRL: "دختر",
  COUPLE: "زوج",
  FAMILY: "خانواده",
  FATHER_SON: "پدر و پسر",
  FATHER_DAUGHTER: "پدر و دختر",
  MOTHER_CHILD: "مادر و فرزند",
  FRIENDS: "گروه دوستان",
};

export const AGE_RANGES: Record<string, string> = {
  "10-14": "۱۰ تا ۱۴ سال",
  "15-18": "۱۵ تا ۱۸ سال",
  "19-30": "۱۹ تا ۳۰ سال",
  "30+": "بالاتر از ۳۰ سال",
};

export const STATUS: Record<string, string> = {
  NEW: "جدید",
  CONTACTED: "تماس گرفته شد",
  GROUPED: "گروه‌بندی شد",
  CANCELLED: "لغو شد",
};

/** هر بازه‌ی انتخابی به شکل «روز:ساعت»، مثلاً sat:17-20 ذخیره می‌شود */
export const slotKey = (day: string, band: string) => `${day}:${band}`;

export const ALL_SLOTS: string[] = DAYS.flatMap(([d]) => BANDS.map(([b]) => slotKey(d, b)));

export function slotLabel(key: string) {
  const [d, b] = key.split(":");
  const day = DAYS.find(([k]) => k === d)?.[1] ?? d;
  const band = BANDS.find(([k]) => k === b)?.[1] ?? b;

  return `${day} ${band}`;
}
