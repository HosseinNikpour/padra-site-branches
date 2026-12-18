"use client";

import Link from "next/link";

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
import { PAYMENT_METHOD_LABEL, paymentMethodLabel } from "@/lib/payment-method";
import { matchesQuery } from "@/lib/search";

import DailyView from "./DailyView";
import EditBookingDialog from "./EditBookingDialog";
import BookingRow from "./BookingRow";
import { KIND_LABEL, STATUS_LABEL, formatDate, noShowCount, type Booking } from "./booking-ui";
import MonthView from "./MonthView";
import StaffBookingForm from "./StaffBookingForm";
import "./bookings-views.css";
import "./bookings-list.css";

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
    paymentMethodLabel(booking.paymentMethod),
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
  const [titleFilter, setTitleFilter] = useState("");
  const [slotFilter, setSlotFilter] = useState("");
  const [catalog, setCatalog] = useState<string[]>([]);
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

  // نام همه‌ی بازی‌ها و ایونت‌های فعال برای فیلتر (مستقل از تاریخ)؛ اگر دسترسی نبود، از رزروهای بارگذاری‌شده استفاده می‌شود
  useEffect(() => {
    let active = true;

    fetch("/api/bookings/staff")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setCatalog([
          ...(data.games ?? []).map((g: { name: string }) => g.name),
          ...(data.events ?? []).map((e: { name: string }) => e.name),
        ]);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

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

  const titleOptions = useMemo(() => {
    const names = new Set<string>(catalog);
    bookings.forEach((b) => {
      if (b.kind === "game" || b.kind === "event") names.add(b.title);
    });
    return [...names].sort((a, b) => a.localeCompare(b, "fa"));
  }, [catalog, bookings]);

  // سانس‌های موجود (ساعت شروع تا پایان) بر اساس رزروهای بارگذاری‌شده و بازی انتخابی
  const slotOptions = useMemo(() => {
    const map = new Map<string, string>();
    bookings
      .filter((b) => (!titleFilter || b.title === titleFilter) && (!kindFilter || b.kind === kindFilter))
      .forEach((b) => map.set(b.startTime, b.endTime === b.startTime ? b.startTime : `${b.startTime} – ${b.endTime}`));
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [bookings, titleFilter, kindFilter]);

  // جست‌وجوی سمت کلاینت روی همه‌ی مشخصات رزرو
  const visible = useMemo(
    () =>
      bookings.filter(
        (booking) =>
          (!kindFilter || booking.kind === kindFilter) &&
          (!titleFilter || booking.title === titleFilter) &&
          (!slotFilter || booking.startTime === slotFilter) &&
          matchesQuery(searchText(booking), query)
      ),
    [bookings, query, kindFilter, titleFilter, slotFilter]
  );

  const hasLocalFilter = Boolean(kindFilter || titleFilter || slotFilter || query);

  function clearLocalFilters() {
    setKindFilter("");
    setTitleFilter("");
    setSlotFilter("");
    setQuery("");
  }

  const live = visible.filter((booking) => booking.status !== "CANCELLED");
  const totalPaid = live.reduce((sum, booking) => sum + booking.paidAmount, 0);
  const today = businessNow();
  const noShowTotal = visible.reduce((sum, booking) => sum + noShowCount(booking, today), 0);
  const paidByMethod = live.reduce<Record<string, number>>((acc, booking) => {
    const key = booking.paymentMethod ?? "NONE";
    acc[key] = (acc[key] ?? 0) + booking.paidAmount;
    return acc;
  }, {});
  const totalDue = live.reduce((sum, booking) => sum + Math.max(booking.amount - booking.paidAmount, 0), 0);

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
      headerAction={
        <Link href="/admin/bookings/rounds" className="crud-button crud-button--secondary">
          نتایج مراحل بازی
        </Link>
      }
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
        <div className="bf-bar">
          <CrudField label="تاریخ (شمسی)" className="bf-date">
            <JalaliDateSelect
              value={date || businessNow().date}
              onChange={setDate}
              yearsBefore={2}
              yearsAfter={1}
            />
          </CrudField>

          <CrudField label="میان‌بر تاریخ">
            <div className="bf-quick">
              <button type="button" className={`crud-button ${date === businessNow().date ? "" : "crud-button--secondary"}`} onClick={() => setDate(businessNow().date)}>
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
            </div>
          </CrudField>

          <CrudField label="بازی / ایونت">
            <select
              value={titleFilter}
              onChange={(e) => {
                setTitleFilter(e.target.value);
                setSlotFilter("");
              }}
            >
              <option value="">همه</option>
              {titleOptions.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </CrudField>

          <CrudField label="سانس">
            <select value={slotFilter} onChange={(e) => setSlotFilter(e.target.value)}>
              <option value="">همه</option>
              {slotOptions.map(([start, label]) => (
                <option key={start} value={start}>{label}</option>
              ))}
            </select>
          </CrudField>

          <CrudField label="نوع">
            <select
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value);
                setSlotFilter("");
              }}
            >
              <option value="">همه‌ی انواع</option>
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

          <CrudField label="جست‌وجو" className="bf-wide">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="نام، موبایل، کد رهگیری، بازی، توضیحات..."
              aria-label="جست‌وجو در رزروها"
            />
          </CrudField>

          {hasLocalFilter && (
            <button type="button" className="bf-clear bf-wide" onClick={clearLocalFilters}>
              حذف فیلترها و جست‌وجو
            </button>
          )}
        </div>

        {error && (
          <div className="crud-alert crud-alert--error" role="alert">
            {error}
          </div>
        )}

        {view === "day" && !date && <div className="crud-empty">برای نمای روزانه، یک تاریخ را انتخاب کنید.</div>}

        {view === "day" && !loading ? (
          <DailyView bookings={visible} />
        ) : loading ? (
          <div className="crud-empty">در حال دریافت...</div>
        ) : visible.length === 0 ? (
          <div className="crud-empty">{bookings.length ? "موردی با این جست‌وجو پیدا نشد." : "رزروی پیدا نشد."}</div>
        ) : (
          <>
            <div className="bk-sum">
              <span>رزرو <b>{visible.length.toLocaleString("fa-IR")}</b></span>
              <span>نفرات فعال <b>{activePeople.toLocaleString("fa-IR")}</b></span>
              <span className="warn" title="نفرات رزروشده‌ی سانس‌های تمام‌شده که در صفحه‌ی «نفرات» ثبت ورود نشده‌اند">
                نیامده <b>{noShowTotal.toLocaleString("fa-IR")}</b> نفر
              </span>
              <span>دریافتی <b>{totalPaid.toLocaleString("fa-IR")}</b> تومان</span>
              <span className="due">باقی‌مانده <b>{totalDue.toLocaleString("fa-IR")}</b> تومان</span>
            </div>

            <div className="bk-sum bk-sum--methods">
              <em>دریافتی به تفکیک نوع پرداخت:</em>
              {(["CARD_TO_CARD", "CASH", "POS", "GATEWAY"] as const).map((method) => (
                <span key={method}>
                  {PAYMENT_METHOD_LABEL[method]} <b>{(paidByMethod[method] ?? 0).toLocaleString("fa-IR")}</b> تومان
                </span>
              ))}
              {(paidByMethod.NONE ?? 0) > 0 && (
                <span className="due">نوع ثبت نشده <b>{paidByMethod.NONE.toLocaleString("fa-IR")}</b> تومان</span>
              )}
            </div>

            <div className="bk-list">
              {visible.map((booking) => (
                <BookingRow
                  key={booking.id}
                  booking={booking}
                  busy={busyId === booking.id}
                  onEdit={() => setEditing(booking)}
                  onStatus={(next) => changeStatus(booking.id, next)}
                />
              ))}
            </div>
          </>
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
