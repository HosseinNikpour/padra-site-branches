"use client";

import Link from "next/link";
import { useState } from "react";

import { paymentMethodLabel } from "@/lib/payment-method";

import { businessNow } from "@/lib/availability";

import { KIND_LABEL, STATUS_LABEL, noShowCount, shortDate, type Booking } from "./booking-ui";
import "./bookings-list.css";

const fa = (n: number) => n.toLocaleString("fa-IR");

function statusInfo(b: Booking): { label: string; tone: "ok" | "wait" | "off" } {
  if (b.status === "CANCELLED") return { label: "لغو شده", tone: "off" };

  if (b.status === "PENDING") {
    const expired = b.expiresAt && new Date(b.expiresAt).getTime() < Date.now();
    return expired ? { label: "منقضی شده", tone: "off" } : { label: STATUS_LABEL.PENDING, tone: "wait" };
  }

  return { label: b.source === "STAFF" ? "ثبت حضوری" : STATUS_LABEL.CONFIRMED, tone: "ok" };
}

/** هر رزرو یک کارت فشرده؛ موارد کم‌اهمیت (ثبت‌کننده، زمان ثبت، کد رهگیری...) پشت «جزئیات» پنهان است. */
export default function BookingRow({
  booking: b,
  busy,
  onEdit,
  onStatus,
}: {
  booking: Booking;
  busy: boolean;
  onEdit: () => void;
  onStatus: (next: Booking["status"]) => void;
}) {
  const [open, setOpen] = useState(false);

  const status = statusInfo(b);
  const cancelled = b.status === "CANCELLED";
  const remaining = Math.max(b.amount - b.paidAmount, 0);
  const noShow = noShowCount(b, businessNow());
  const canAttend = (b.kind === "game" || b.kind === "event") && !cancelled;

  return (
    <article className={`bk ${cancelled ? "bk--off" : ""}`}>
      <div className="bk-when">
        <b dir="ltr">{b.startTime}</b>
        {b.endTime !== b.startTime && <span dir="ltr">تا {b.endTime}</span>}
        <small>{shortDate(b.date)}</small>
      </div>

      <div className="bk-main">
        <h3>
          <span className="bk-title">{b.title}</span>
          <span className="crud-tag">{KIND_LABEL[b.kind]}</span>
          <span className={`bk-badge bk-badge--${status.tone}`}>{status.label}</span>
        </h3>

        <p className="bk-who">
          <span>{b.customerName}</span>
          <span className="bk-src">{b.source === "STAFF" ? "حضوری" : b.registered ? "عضو" : "مهمان"}</span>
          {b.customerPhone && (
            <a href={`tel:${b.customerPhone}`} dir="ltr">{b.customerPhone}</a>
          )}
        </p>

        {b.details && <p className="bk-sub">{b.details}</p>}
        {b.note && <p className="bk-sub">{b.note}</p>}
      </div>

      <div className="bk-money">
        <span className="bk-people">{fa(b.quantity)} نفر</span>
        {noShow > 0 && <span className="bk-noshow">نیامده {fa(noShow)} نفر</span>}
        <span className="bk-amount"><b>{fa(b.amount)}</b> تومان</span>
        {cancelled ? (
          <span className="bk-rem bk-rem--off">—</span>
        ) : remaining > 0 ? (
          <span className="bk-rem bk-rem--due">باقی‌مانده {fa(remaining)}</span>
        ) : (
          <span className="bk-rem bk-rem--ok">تسویه شده</span>
        )}
        <small>
          {paymentMethodLabel(b.paymentMethod) !== "—" ? paymentMethodLabel(b.paymentMethod) : "نوع پرداخت ثبت نشده"}
        </small>
      </div>

      <div className="bk-actions">
        <button type="button" className="crud-button crud-button--secondary" onClick={onEdit}>ویرایش</button>

        {canAttend && (
          <Link href={`/admin/bookings/${b.id}/attendees`} className="crud-button crud-button--secondary">
            نفرات ({fa(b.attendeesCount ?? 0)}/{fa(b.quantity)})
          </Link>
        )}

        {b.status !== "CONFIRMED" && (
          <button type="button" className="crud-button crud-button--secondary" disabled={busy} onClick={() => onStatus("CONFIRMED")}>
            تأیید
          </button>
        )}

        {!cancelled && (
          <button type="button" className="crud-button crud-button--danger" disabled={busy} onClick={() => onStatus("CANCELLED")}>
            لغو
          </button>
        )}
      </div>

      <button type="button" className="bk-toggle" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? "بستن جزئیات" : "جزئیات"}
        <i aria-hidden="true">{open ? "▴" : "▾"}</i>
      </button>

      {open && (
        <dl className="bk-details">
          <div><dt>شعبه</dt><dd>{b.branchName ?? "—"}</dd></div>
          <div>
            <dt>کد رهگیری</dt>
            <dd dir="ltr">{b.trackingCode ?? "—"}{b.paymentRef ? ` (ref: ${b.paymentRef})` : ""}</dd>
          </div>
          <div><dt>ثبت‌کننده</dt><dd>{b.source === "STAFF" ? (b.createdByName ?? "پرسنل") : "آنلاین (خود مشتری)"}</dd></div>
          <div>
            <dt>زمان ثبت</dt>
            <dd>
              {new Date(b.createdAt).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" })}
              {" — "}
              {new Date(b.createdAt).toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit" })}
            </dd>
          </div>
          <div><dt>پرداخت‌شده</dt><dd>{fa(b.paidAmount)} تومان</dd></div>
          {!!b.discountAmount && (
            <div><dt>تخفیف{b.discountCode ? ` (${b.discountCode})` : ""}</dt><dd>{fa(b.discountAmount)} تومان</dd></div>
          )}
        </dl>
      )}
    </article>
  );
}
