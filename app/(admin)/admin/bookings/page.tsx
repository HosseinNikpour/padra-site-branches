"use client";

import { useFeedback } from "@/components/ui/Feedback";
import { useCallback, useEffect, useMemo, useState } from "react";

import {
  CrudCard,
  CrudField,
  CrudPage,
} from "@/components/admin/crud/CrudPage";
import JalaliDateSelect from "@/components/staff/JalaliDateSelect";
import "@/components/staff/staff.css";
import { businessNow } from "@/lib/availability";
import { matchesQuery } from "@/lib/search";

import DailyView from "./DailyView";
import EditBookingDialog from "./EditBookingDialog";
import MonthView from "./MonthView";
import StaffBookingForm from "./StaffBookingForm";
import "./bookings-views.css";

type Booking = {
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
  gameId?: number | null;
  eventId?: number | null;
  branchSlug?: string | null;
  birthdayData?: Record<string, unknown> | null;
};

const KIND_LABEL: Record<Booking["kind"], string> = {
  game: "بازی",
  event: "ایونت",
  birthday: "تولد",
  camp: "اردو",
};

const STATUS_LABEL: Record<Booking["status"], string> = {
  PENDING: "در انتظار پرداخت",
  CONFIRMED: "پرداخت‌شده",
  CANCELLED: "لغو شده",
};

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

function searchText(booking: Booking) {
  return [
    booking.title,
    KIND_LABEL[booking.kind],
    booking.details ?? "",
    booking.date,
    formatDate(booking.date),
    booking.startTime,
    booking.endTime,
    booking.customerName,
    booking.customerPhone,
    booking.trackingCode ?? "",
    String(booking.quantity),
    String(booking.amount),
    STATUS_LABEL[booking.status],
    booking.source === "STAFF" ? "حضوری ثبت حضوری" : booking.registered ? "عضو" : "مهمان",
    booking.note ?? "",
    booking.createdByName ?? "",
    booking.branchName ?? "",
    booking.discountCode ?? "",
  ].join(" ");
}

export default function AdminBookingsPage() {
    const { confirm: confirmDialog, toast } = useFeedback();
    const [editing, setEditing] = useState<Booking | null>(null);
  const [date, setDate] = useState(() => businessNow().date);
  // پیش‌فرض: رزروهای پرداخت‌شده‌ی امروز
  const [status, setStatus] = useState("CONFIRMED");
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState("");
  const [view, setView] = useState<"list" | "day" | "month">("list");
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = new URLSearchParams();
      if (date) params.set("date", date);
      if (status) params.set("status", status);

      const response = await fetch(`/api/bookings?${params.toString()}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "خطا در دریافت رزروها");
      }

      setBookings(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در دریافت رزروها");
    } finally {
      setLoading(false);
    }
  }, [date, status]);

  useEffect(() => {
    load();
  }, [load]);

  async function changeStatus(id: number, next: Booking["status"]) {
    if (
      next === "CANCELLED" &&
      !await confirmDialog("این رزرو لغو شود؟ ظرفیت نوبت دوباره آزاد می‌شود.")
    ) {
      return;
    }

    try {
      setBusyId(id);
      setError("");

      const response = await fetch(`/api/bookings/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "خطا در تغییر وضعیت");
      }

      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در تغییر وضعیت");
    } finally {
      setBusyId(null);
    }
  }

  // جست‌وجوی سمت کلاینت روی همه‌ی ستون‌های جدول
  const visible = useMemo(
    () => bookings.filter((booking) => (!kindFilter || booking.kind === kindFilter) && matchesQuery(searchText(booking), query)),
    [bookings, query, kindFilter]
  );

  const activePeople = visible
    .filter((booking) => booking.status !== "CANCELLED")
    .reduce((sum, booking) => sum + booking.quantity, 0);

  return (
    <CrudPage
      eyebrow="PADRA BOOKINGS"
      title="رزروها"
      description="رزروهای ثبت‌شده‌ی مشتریان. لغو یک رزرو، ظرفیت آن نوبت را بلافاصله آزاد می‌کند."
      count={visible.length}
      countLabel="رزرو"
    >
      <StaffBookingForm onCreated={load} />

      <div className="bv-tabs" role="tablist">
        <button type="button" className={`bv-tab ${view === "list" ? "on" : ""}`} onClick={() => setView("list")}>فهرست رزروها</button>
        <button type="button" className={`bv-tab ${view === "day" ? "on" : ""}`} onClick={() => setView("day")}>نمای روزانه (تجمیعی)</button>
        <button type="button" className={`bv-tab ${view === "month" ? "on" : ""}`} onClick={() => setView("month")}>جدول ماهانه</button>
      </div>

      {view === "month" && (
        <CrudCard title="جدول ماهانه" description="خلاصه‌ی رزروهای هر روز؛ با کلیک روی هر روز، نمای تجمیعی همان روز باز می‌شود.">
          <MonthView
            onPickDay={(d) => {
              setDate(d);
              setView("day");
            }}
          />
        </CrudCard>
      )}

      {view !== "month" && (
      <CrudCard
        title="فهرست رزروها"
        description={
          date
            ? `${formatDate(date)} — مجموع نفرات فعال: ${activePeople.toLocaleString("fa-IR")}`
            : `همه‌ی تاریخ‌ها — مجموع نفرات فعال: ${activePeople.toLocaleString("fa-IR")}`
        }
      >
        <div className="bf-filters">
          <CrudField label="تاریخ (شمسی)">
            <JalaliDateSelect
              value={date || businessNow().date}
              onChange={setDate}
              yearsBefore={2}
              yearsAfter={1}
            />
          </CrudField>

          <button type="button" className="crud-button crud-button--secondary" onClick={() => setDate(businessNow().date)}>
            امروز
          </button>
          <button
            type="button"
            className={`crud-button ${date ? "crud-button--secondary" : ""}`}
            onClick={() => setDate("")}
            title="فیلتر تاریخ خاموش می‌شود"
          >
            همه‌ی تاریخ‌ها
          </button>

          <CrudField label="نوع">
            <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
              <option value="">همه (بازی، ایونت، تولد، اردو)</option>
              <option value="game">بازی</option>
              <option value="event">ایونت</option>
              <option value="birthday">تولد</option>
              <option value="camp">اردو</option>
            </select>
          </CrudField>

          <CrudField label="وضعیت">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">همه</option>
              <option value="CONFIRMED">پرداخت‌شده</option>
              <option value="PENDING">در انتظار پرداخت</option>
              <option value="CANCELLED">لغو شده</option>
            </select>
          </CrudField>
        </div>

        {error && (
          <div className="crud-alert crud-alert--error" role="alert">
            {error}
          </div>
        )}

        <div className="crud-form-grid" style={{ marginTop: 12 }}>
          <CrudField label="جست‌وجو در همه‌ی ستون‌ها">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="نام، موبایل، کد رهگیری، بازی، توضیحات..."
              aria-label="جست‌وجو در جدول رزروها"
            />
          </CrudField>
        </div>

        {view === "day" && !date && <div className="crud-empty">برای نمای روزانه، یک تاریخ را انتخاب کنید.</div>}

        {view === "day" && !loading ? (
          <DailyView bookings={visible} />
        ) : loading ? (
          <div className="crud-empty">در حال دریافت...</div>
        ) : visible.length === 0 ? (
          <div className="crud-empty">{bookings.length ? "موردی با این جست‌وجو پیدا نشد." : "رزروی پیدا نشد."}</div>
        ) : (
          <div className="crud-table-wrap">
            <table className="crud-table">
              <thead>
                <tr>
                  <th>بازی / ایونت / تولد / اردو</th>
                  <th>شعبه</th>
                  <th>تاریخ</th>
                  <th>ساعت</th>
                  <th>مشتری</th>
                  <th>موبایل</th>
                  <th>کد رهگیری</th>
                  <th>نفرات</th>
                  <th>مبلغ کل</th>
                  <th>پرداخت‌شده</th>
                  <th>باقی‌مانده</th>
                  <th>ثبت‌کننده</th>
                  <th>زمان ثبت</th>
                  <th>وضعیت</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((booking) => (
                  <tr key={booking.id}>
                    <td>
                      <strong>{booking.title}</strong>{" "}
                      <span className="crud-tag">
                        {KIND_LABEL[booking.kind]}
                      </span>
                      {booking.details && (
                        <small style={{ display: "block", color: "#7b8da3" }}>{booking.details}</small>
                      )}
                    </td>
                    <td>{booking.branchName ?? "—"}</td>
                    <td>{formatDate(booking.date)}</td>
                    <td dir="ltr">
                      {booking.startTime === booking.endTime ? booking.startTime : `${booking.startTime} – ${booking.endTime}`}
                    </td>
                    <td>
                      {booking.customerName}{" "}
                      <span className="crud-tag">
                        {booking.source === "STAFF" ? "حضوری" : booking.registered ? "عضو" : "مهمان"}
                      </span>
                      {booking.source === "STAFF" && (
                        <small style={{ display: "block", color: "#7b8da3" }}>
                          {booking.note}
                          {booking.createdByName ? ` — ثبت: ${booking.createdByName}` : ""}
                        </small>
                      )}
                    </td>
                    <td dir="ltr">{booking.customerPhone || "—"}</td>
                    <td dir="ltr">
                      {booking.trackingCode ?? "—"}
                      {booking.paymentRef && (
                        <small style={{ display: "block", color: "#7b8da3" }}>
                          ref: {booking.paymentRef}
                        </small>
                      )}
                    </td>
                    <td>{booking.quantity.toLocaleString("fa-IR")}</td>
                    <td>
                      {booking.amount.toLocaleString("fa-IR")} تومان
                      {!!booking.discountAmount && (
                        <small style={{ display: "block", color: "#0c8a50" }}>
                          تخفیف {booking.discountCode}: {booking.discountAmount.toLocaleString("fa-IR")}-
                        </small>
                      )}
                    </td>
                    <td>{booking.paidAmount.toLocaleString("fa-IR")}</td>
                    <td style={{ fontWeight: 700, color: booking.status === "CANCELLED" ? "#7b8da3" : booking.amount - booking.paidAmount > 0 ? "#b42318" : "#0c8a50" }}>
                      {booking.status === "CANCELLED"
                        ? "—"
                        : booking.amount - booking.paidAmount > 0
                          ? (booking.amount - booking.paidAmount).toLocaleString("fa-IR")
                          : "تسویه"}
                    </td>
                    <td>
                      {booking.source === "STAFF" ? (booking.createdByName ?? "پرسنل") : "آنلاین (خود مشتری)"}
                    </td>
                    <td>
                      {new Date(booking.createdAt).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" })}
                      <small style={{ display: "block", color: "#7b8da3" }} dir="ltr">
                        {new Date(booking.createdAt).toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" })}
                      </small>
                    </td>
                    <td>
                      <span
                        className={`crud-status ${
                          booking.status === "CANCELLED"
                            ? "crud-status--inactive"
                            : ""
                        }`}
                      >
                        {booking.status === "PENDING" &&
                        booking.expiresAt &&
                        new Date(booking.expiresAt).getTime() < Date.now()
                          ? "منقضی شده"
                          : booking.source === "STAFF" && booking.status === "CONFIRMED"
                            ? "ثبت حضوری"
                            : STATUS_LABEL[booking.status]}
                      </span>
                    </td>
                    <td>
                      <div className="crud-row-actions">
                        <button type="button" className="crud-button crud-button--secondary" onClick={() => setEditing(booking)}>
                          ویرایش
                        </button>
                        {booking.status !== "CONFIRMED" && (
                          <button
                            type="button"
                            className="crud-button crud-button--secondary"
                            disabled={busyId === booking.id}
                            onClick={() => changeStatus(booking.id, "CONFIRMED")}
                          >
                            تأیید
                          </button>
                        )}
                        {booking.status !== "CANCELLED" && (
                          <button
                            type="button"
                            className="crud-button crud-button--danger"
                            disabled={busyId === booking.id}
                            onClick={() => changeStatus(booking.id, "CANCELLED")}
                          >
                            لغو
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CrudCard>
      )}

      {editing && (
        <EditBookingDialog
          key={editing.id}
          booking={editing}
          onClose={() => setEditing(null)}
          onSaved={() => load()}
        />
      )}
    </CrudPage>
  );
}
