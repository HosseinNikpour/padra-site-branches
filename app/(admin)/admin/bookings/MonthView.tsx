"use client";

import { useEffect, useMemo, useState } from "react";

import { businessNow } from "@/lib/availability";
import { JALALI_MONTHS, WEEKDAY_SHORT, monthRange, toGregorian, toJalali, weekdayIndex } from "@/lib/jalali";

import "./bookings-views.css";

type Item = { date: string; kind: "game" | "event" | "birthday" | "camp"; title: string; count: number; people: number };

const fa = (n: number) => n.toLocaleString("fa-IR");
const KIND_LABEL = { game: "بازی", event: "ایونت", birthday: "تولد", camp: "اردو" } as const;

/** جدول ماهانه‌ی شمسی: در هر روز، خلاصه‌ی رزروها با رنگ هر نوع */
export default function MonthView({ onPickDay }: { onPickDay: (date: string) => void }) {
  const today = businessNow().date;
  const start = toJalali(today);
  const [jy, setJy] = useState(start.jy);
  const [jm, setJm] = useState(start.jm);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const { start: first, end: last, days } = useMemo(() => monthRange(jy, jm), [jy, jm]);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError("");
    fetch(`/api/bookings/summary?from=${first}&to=${last}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => null);
        if (!r.ok || !Array.isArray(d)) throw new Error(d?.error ?? "خطا در دریافت خلاصه‌ی ماه");
        if (active) setItems(d);
      })
      .catch((e: Error) => active && (setItems([]), setError(e.message)))
      .finally(() => active && setLoading(false));

    return () => {
      active = false;
    };
  }, [first, last]);

  function shift(delta: number) {
    const m = jm + delta;

    if (m < 1) {
      setJy(jy - 1);
      setJm(12);
    } else if (m > 12) {
      setJy(jy + 1);
      setJm(1);
    } else {
      setJm(m);
    }
  }

  const byDate = useMemo(() => {
    const map = new Map<string, Item[]>();

    for (const it of items) map.set(it.date, [...(map.get(it.date) ?? []), it]);
    for (const list of map.values()) list.sort((a, b) => a.kind.localeCompare(b.kind) || a.title.localeCompare(b.title, "fa"));

    return map;
  }, [items]);

  const offset = weekdayIndex(first); // شنبه = ۰
  const cells: (string | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: days }, (_, i) => toGregorian(jy, jm, i + 1)),
  ];

  return (
    <div>
      <div className="bm-head">
        <button type="button" className="crud-button crud-button--secondary" onClick={() => shift(-1)}>ماه قبل</button>
        <h3>{JALALI_MONTHS[jm - 1]} {jy.toLocaleString("fa-IR", { useGrouping: false })}</h3>
        <button type="button" className="crud-button crud-button--secondary" onClick={() => shift(1)}>ماه بعد</button>
        <button type="button" className="crud-button crud-button--secondary" onClick={() => { setJy(start.jy); setJm(start.jm); }}>این ماه</button>
      </div>

      <div className="bm-legend">
        {(Object.keys(KIND_LABEL) as (keyof typeof KIND_LABEL)[]).map((k) => (
          <span key={k} className={`bv-chip k-${k}`}>{KIND_LABEL[k]}</span>
        ))}
      </div>

      {error && <div className="crud-alert crud-alert--error" role="alert">{error}</div>}
      {loading && <div className="crud-empty">در حال دریافت...</div>}

      <div className="bm-scroll">
        <div className="bm-grid">
          {WEEKDAY_SHORT.map((d, i) => (
            <div key={i} className="bm-dow">{["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"][i] ?? d}</div>
          ))}

          {cells.map((date, i) =>
            date ? (
              <button type="button" key={date} className={`bm-cell ${date === today ? "today" : ""}`} onClick={() => onPickDay(date)} title="نمایش جزئیات این روز">
                <span className="bm-day">{fa(toJalali(date).jd)}</span>
                {(byDate.get(date) ?? []).map((it) => (
                  <span key={`${it.kind}|${it.title}`} className={`bm-line k-${it.kind}`} title={`${fa(it.people)} نفر`}>
                    {it.title} <b>{fa(it.count)}</b> عدد
                  </span>
                ))}
              </button>
            ) : (
              <div key={`e${i}`} className="bm-cell empty" />
            )
          )}
        </div>
      </div>
    </div>
  );
}

