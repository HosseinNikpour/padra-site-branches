import { normalizeDigits } from "@/lib/availability";

/** تعداد مراحل بازی */
export const GAME_ROUNDS = 5;

/**
 * W = برد، L = باخت (حذف از بازی)،
 * R = باخت ولی «شانس مجدد» گرفت و در بازی می‌ماند،
 * - = هنوز نامشخص
 */
export type RoundResult = "W" | "L" | "R" | "-";

/**
 * رشته‌ی ذخیره‌شده را به آرایه‌ی ۵تایی تبدیل می‌کند.
 * هر کس در یک مرحله ببازد (L) حذف می‌شود، پس مرحله‌های بعد از آن همیشه «نامشخص» است؛
 * اما اگر شانس مجدد (R) بگیرد حذف نمی‌شود و بازی را ادامه می‌دهد.
 */
export function parseRounds(value?: string | null): RoundResult[] {
  const out: RoundResult[] = [];
  let eliminated = false;

  for (let i = 0; i < GAME_ROUNDS; i++) {
    const ch = value?.[i];

    if (eliminated || (ch !== "W" && ch !== "L" && ch !== "R")) {
      out.push("-");
      continue;
    }

    out.push(ch);
    if (ch === "L") eliminated = true;
  }

  return out;
}

export function serializeRounds(rounds: readonly RoundResult[]) {
  return parseRounds(rounds.join("")).join("");
}

/** آیا بازیکن وارد مرحله‌ی index (از صفر) می‌شود؟ یعنی تا قبل از آن نباخته است */
export function isAlive(rounds: readonly RoundResult[], index: number) {
  return rounds.slice(0, index).every((r) => r !== "L");
}

export type Standing =
  | { kind: "champion"; revives: number }
  | { kind: "eliminated"; round: number; revives: number } // مرحله‌ای که در آن باخته (از ۱)
  | { kind: "playing"; round: number; revives: number }; // مرحله‌ای که منتظر نتیجه‌اش است (از ۱)

export function standing(rounds: readonly RoundResult[]): Standing {
  const revives = rounds.filter((r) => r === "R").length;

  const lost = rounds.indexOf("L");
  if (lost >= 0) return { kind: "eliminated", round: lost + 1, revives };

  const pending = rounds.indexOf("-");
  if (pending < 0) return { kind: "champion", revives };

  return { kind: "playing", round: pending + 1, revives };
}

/** مرتب‌سازی بر اساس شماره کاور (عددی/طبیعی)؛ بدون کاور آخر لیست، سپس به ترتیب نام */
export function compareCover(a: { coverNumber: string; fullName: string }, b: { coverNumber: string; fullName: string }) {
  const ca = normalizeDigits(a.coverNumber.trim());
  const cb = normalizeDigits(b.coverNumber.trim());

  if (!ca && cb) return 1;
  if (ca && !cb) return -1;

  if (ca && cb) {
    const byCover = ca.localeCompare(cb, "en", { numeric: true });
    if (byCover !== 0) return byCover;
  }

  return a.fullName.localeCompare(b.fullName, "fa");
}
