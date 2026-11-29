"use client";

import { bizMinutes } from "@/lib/availability";

import "./bookings-views.css";

type Row = {
  id: number;
  kind: "game" | "event" | "birthday" | "camp";
  title: string;
  startTime: string;
  endTime: string;
  customerName: string;
  customerPhone: string;
  quantity: number;
  amount: number;
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
  expiresAt: string | null;
  details?: string | null;
};

const fa = (n: number) => n.toLocaleString("fa-IR");
const timeText = (r: { startTime: string; endTime: string }) => (r.startTime === r.endTime ? r.startTime : `${r.startTime} – ${r.endTime}`);

type Group = { key: string; title: string; time: string; start: number; count: number; people: number; names: string[] };

/** تجمیع بازی/ایونت: هر عنوان در هر ساعت یک ردیف */
function group(rows: Row[]): Group[] {
  const map = new Map<string, Group>();

  for (const r of rows) {
    const key = `${r.title}|${r.startTime}|${r.endTime}`;
    const g = map.get(key) ?? { key, title: r.title, time: timeText(r), start: bizMinutes(r.startTime), count: 0, people: 0, names: [] };

    g.count += 1;
    g.people += r.quantity;
    g.names.push(`${r.customerName}${r.quantity > 1 ? ` ×${fa(r.quantity)}` : ""}`);
    map.set(key, g);
  }

  return [...map.values()].sort((a, b) => a.start - b.start || a.title.localeCompare(b.title, "fa"));
}

function Aggregated({ kind, label, rows }: { kind: "game" | "event"; label: string; rows: Row[] }) {
  const groups = group(rows);
  const people = groups.reduce((s, g) => s + g.people, 0);

  return (
    <section className={`bv-section k-${kind}`}>
      <h3><i />{label}</h3>
      {groups.length === 0 ? (
        <div className="crud-empty">رزروی برای این روز نیست.</div>
      ) : (
        <div className="crud-table-wrap">
          <table className="crud-table">
            <thead>
              <tr><th>{kind === "game" ? "بازی" : "ایونت"}</th><th>ساعت</th><th>تعداد رزرو</th><th>مجموع نفرات</th></tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.key}>
                  <td>
                    <strong>{g.title}</strong>
                    <span className="bv-names">{g.names.join("، ")}</span>
                  </td>
                  <td dir="ltr">{g.time}</td>
                  <td>{fa(g.count)}</td>
                  <td><strong>{fa(g.people)}</strong></td>
                </tr>
              ))}
              <tr className="bv-total"><td colSpan={3}>جمع نفرات</td><td>{fa(people)}</td></tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Individual({ kind, label, rows }: { kind: "birthday" | "camp"; label: string; rows: Row[] }) {
  const sorted = [...rows].sort((a, b) => bizMinutes(a.startTime) - bizMinutes(b.startTime));

  return (
    <section className={`bv-section k-${kind}`}>
      <h3><i />{label}</h3>
      {sorted.length === 0 ? (
        <div className="crud-empty">رزروی برای این روز نیست.</div>
      ) : (
        <div className="crud-table-wrap">
          <table className="crud-table">
            <thead>
              <tr><th>عنوان</th><th>ساعت</th><th>{kind === "camp" ? "هماهنگ‌کننده" : "مشتری"}</th><th>موبایل</th><th>نفرات</th><th>مبلغ</th></tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.title}</strong>
                    {r.details && <span className="bv-names">{r.details}</span>}
                  </td>
                  <td dir="ltr">{timeText(r)}</td>
                  <td>{r.customerName}</td>
                  <td dir="ltr">{r.customerPhone || "—"}</td>
                  <td>{fa(r.quantity)}</td>
                  <td>{fa(r.amount)} تومان</td>
                </tr>
              ))}
              <tr className="bv-total"><td colSpan={4}>جمع</td><td>{fa(sorted.reduce((s, r) => s + r.quantity, 0))}</td><td /></tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** نمای تجمیعی یک روز: بازی‌ها به تفکیک ساعت، ایونت‌ها، و تولدها و اردوها جدا جدا */
export default function DailyView({ bookings }: { bookings: Row[] }) {
  const now = Date.now();
  const active = bookings.filter(
    (b) => b.status !== "CANCELLED" && !(b.status === "PENDING" && b.expiresAt && new Date(b.expiresAt).getTime() < now)
  );
  const of = (kind: Row["kind"]) => active.filter((b) => b.kind === kind);
  const people = (kind: Row["kind"]) => of(kind).reduce((s, b) => s + b.quantity, 0);

  return (
    <div>
      <div className="bv-chips">
        <span className="bv-chip k-game">بازی: {fa(people("game"))} نفر</span>
        <span className="bv-chip k-event">ایونت: {fa(people("event"))} نفر</span>
        <span className="bv-chip k-birthday">تولد: {fa(of("birthday").length)} مورد</span>
        <span className="bv-chip k-camp">اردو: {fa(of("camp").length)} مورد</span>
      </div>

      <Aggregated kind="game" label="بازی‌ها (به تفکیک ساعت)" rows={of("game")} />
      <Aggregated kind="event" label="ایونت‌ها" rows={of("event")} />
      <Individual kind="birthday" label="تولدها" rows={of("birthday")} />
      <Individual kind="camp" label="اردوها" rows={of("camp")} />
    </div>
  );
}
