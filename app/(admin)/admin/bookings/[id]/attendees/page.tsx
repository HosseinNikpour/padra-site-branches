"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { CrudCard, CrudField, CrudPage } from "@/components/admin/crud/CrudPage";
import { useFeedback } from "@/components/ui/Feedback";

import "../../bookings-views.css";
import "./attendees.css";

type BookingInfo = {
  id: number;
  title: string;
  kind: "game" | "event";
  date: string;
  startTime: string;
  endTime: string;
  customerName: string;
  customerPhone: string;
  quantity: number;
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
  trackingCode: string | null;
};

type Row = { id: number | null; fullName: string; phone: string; age: string; gender: string; note: string; coverNumber: string; lockerNumber: string };

const EMPTY: Row = { id: null, fullName: "", phone: "", age: "", gender: "", note: "", coverNumber: "", lockerNumber: "" };
const fa = (n: number) => n.toLocaleString("fa-IR");

function formatDate(date: string) {
  return new Intl.DateTimeFormat("fa-IR", {
    calendar: "persian",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

const isDone = (row: Row) => row.fullName.trim().length >= 2;

/** ثبت اطلاعات تک‌تک نفراتِ یک رزرو هنگام ورود به سانس (نام، موبایل، سن، جنسیت، توضیحات) */
export default function AttendeesPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const { toast } = useFeedback();

  const [booking, setBooking] = useState<BookingInfo | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [truncated, setTruncated] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const res = await fetch(`/api/bookings/${id}/attendees`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "خطا در دریافت اطلاعات");

      const info: BookingInfo = data.booking;
      const saved: Row[] = (data.attendees as { id: number; fullName: string; phone: string; age: number | null; gender: string; note: string; coverNumber: string; lockerNumber: string }[]).map((a) => ({
        id: a.id,
        fullName: a.fullName,
        phone: a.phone,
        age: a.age ? String(a.age) : "",
        gender: a.gender,
        note: a.note,
        coverNumber: a.coverNumber,
        lockerNumber: a.lockerNumber,
      }));

      setBooking(info);
      setTruncated(Math.max(saved.length - info.quantity, 0));
      setRows(Array.from({ length: info.quantity }, (_, i) => saved[i] ?? { ...EMPTY }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت اطلاعات");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (Number.isInteger(id)) load();
    else {
      setLoading(false);
      setError("شناسه رزرو معتبر نیست");
    }
  }, [id, load]);

  const doneCount = useMemo(() => rows.filter(isDone).length, [rows]);

  function update(index: number, patch: Partial<Row>) {
    setRows((list) => list.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  function fillFirstWithBooker() {
    if (!booking) return;
    update(0, { fullName: booking.customerName, phone: booking.customerPhone });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");

    try {
      setBusy(true);

      const res = await fetch(`/api/bookings/${id}/attendees`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendees: rows }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) throw new Error(data.error || "خطا در ذخیره اطلاعات");

      toast(`اطلاعات ${fa(data.count)} نفر ذخیره شد`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره اطلاعات");
    } finally {
      setBusy(false);
    }
  }

  return (
    <CrudPage
      eyebrow="PADRA BOOKINGS"
      title="ثبت اطلاعات نفرات"
      description="هنگام ورود به سانس، مشخصات هر نفر را وارد کنید. ردیف‌های خالی ذخیره نمی‌شوند."
      headerAction={
        <Link href="/admin/bookings" className="crud-button crud-button--secondary">
          بازگشت به رزروها
        </Link>
      }
    >
      {loading && <p>در حال دریافت...</p>}

      {!loading && error && !booking && (
        <div className="crud-alert crud-alert--error" role="alert">{error}</div>
      )}

      {booking && (
        <>
          <CrudCard title={booking.title}>
            <dl className="at-summary">
              <div><dt>تاریخ</dt><dd>{formatDate(booking.date)}</dd></div>
              <div><dt>ساعت</dt><dd dir="ltr" style={{ textAlign: "right" }}>{booking.startTime} – {booking.endTime}</dd></div>
              <div><dt>رزروکننده</dt><dd>{booking.customerName}</dd></div>
              <div><dt>موبایل</dt><dd dir="ltr" style={{ textAlign: "right" }}>{booking.customerPhone || "—"}</dd></div>
              <div><dt>تعداد نفرات رزرو</dt><dd>{fa(booking.quantity)} نفر</dd></div>
              {booking.trackingCode && <div><dt>کد رهگیری</dt><dd dir="ltr" style={{ textAlign: "right" }}>{booking.trackingCode}</dd></div>}
            </dl>
          </CrudCard>

          <CrudCard title="مشخصات نفرات">
            {booking.status === "CANCELLED" && (
              <div className="crud-alert crud-alert--error" role="alert">این رزرو لغو شده و قابل ثبت نفرات نیست.</div>
            )}

            {truncated > 0 && (
              <div className="crud-alert crud-alert--error" role="alert">
                تعداد نفرات رزرو کم شده است؛ {fa(truncated)} نفر آخر نمایش داده نمی‌شوند و با ذخیره حذف می‌شوند.
              </div>
            )}

            <form onSubmit={submit}>
              <div className="at-progress">
                <b>{fa(doneCount)} از {fa(booking.quantity)} نفر ثبت شده</b>
                <div className="at-bar" aria-hidden="true"><i style={{ width: `${booking.quantity ? (doneCount / booking.quantity) * 100 : 0}%` }} /></div>
                <button type="button" className="crud-button crud-button--secondary" onClick={fillFirstWithBooker}>
                  نفر اول همان رزروکننده است
                </button>
              </div>

              <div className="at-list">
                {rows.map((row, i) => (
                  <div key={i} className={`at-row ${isDone(row) ? "done" : ""}`}>
                    <span className="at-num">{fa(i + 1)}</span>

                    <CrudField label="نام و نام خانوادگی">
                      <input value={row.fullName} onChange={(e) => update(i, { fullName: e.target.value })} maxLength={100} autoComplete="off" />
                    </CrudField>

                    <CrudField label="موبایل">
                      <input value={row.phone} onChange={(e) => update(i, { phone: e.target.value })} dir="ltr" inputMode="tel" placeholder="09123456789" autoComplete="off" />
                    </CrudField>

                    <CrudField label="سن">
                      <input type="number" min={1} max={99} value={row.age} onChange={(e) => update(i, { age: e.target.value })} dir="ltr" inputMode="numeric" />
                    </CrudField>

                    <CrudField label="جنسیت">
                      <select value={row.gender} onChange={(e) => update(i, { gender: e.target.value })}>
                        <option value="">—</option>
                        <option value="MALE">پسر / آقا</option>
                        <option value="FEMALE">دختر / خانم</option>
                      </select>
                    </CrudField>

                    <CrudField label="شماره کاور">
                      <input value={row.coverNumber} onChange={(e) => update(i, { coverNumber: e.target.value })} dir="ltr" maxLength={20} autoComplete="off" />
                    </CrudField>

                    <CrudField label="شماره کمد">
                      <input value={row.lockerNumber} onChange={(e) => update(i, { lockerNumber: e.target.value })} dir="ltr" maxLength={20} autoComplete="off" />
                    </CrudField>

                    <CrudField label="توضیحات">
                      <input value={row.note} onChange={(e) => update(i, { note: e.target.value })} maxLength={200} placeholder="مثلاً حساسیت یا نکته‌ی خاص" autoComplete="off" />
                    </CrudField>
                  </div>
                ))}
              </div>

              {error && <div className="crud-alert crud-alert--error" role="alert" style={{ marginTop: 12 }}>{error}</div>}

              <div className="at-actions">
                <button type="submit" className="crud-button" disabled={busy || booking.status === "CANCELLED"}>
                  {busy ? "در حال ذخیره..." : "ذخیره اطلاعات نفرات"}
                </button>
                <Link href="/admin/bookings" className="crud-button crud-button--secondary">بازگشت</Link>
              </div>
            </form>
          </CrudCard>
        </>
      )}
    </CrudPage>
  );
}
