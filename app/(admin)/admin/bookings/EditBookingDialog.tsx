"use client";

import { useEffect, useState, type FormEvent } from "react";

import { CrudField } from "@/components/admin/crud/CrudPage";
import JalaliDateSelect from "@/components/staff/JalaliDateSelect";
import { useFeedback } from "@/components/ui/Feedback";
import { CHILD_AGE_LIMIT } from "@/lib/birthday-pricing";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/lib/payment-method";

import { useDiscountPreview } from "./useDiscountPreview";
import "./bookings-views.css";

export type EditableBooking = {
  id: number;
  kind: "game" | "event" | "birthday" | "camp";
  title: string;
  gameId?: number | null;
  eventId?: number | null;
  branchSlug?: string | null;
  date: string;
  startTime: string;
  endTime: string;
  customerName: string;
  customerPhone: string;
  quantity: number;
  amount: number;
  paidAmount: number;
  paymentMethod?: string | null;
  status: "PENDING" | "CONFIRMED" | "CANCELLED";
  note: string | null;
  discountCode?: string | null;
  discountAmount?: number;
  discountPercent?: number;
  birthdayData?: Record<string, unknown> | null;
};

type SlotOption = { startTime: string; endTime: string; label: string; disabled: boolean; price?: number };

const fa = (n: number) => n.toLocaleString("fa-IR");
const num = (v: unknown) => (typeof v === "number" ? v : null);

/** ویرایش رزرو توسط ادمین: مشخصات، تاریخ و ساعت، تعداد نفرات، مبلغ کل و مبلغ پرداخت‌شده */
export default function EditBookingDialog({
  booking,
  onClose,
  onSaved,
}: {
  booking: EditableBooking;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { toast, confirm } = useFeedback();
  const kind = booking.kind;
  const bd = (booking.birthdayData ?? {}) as Record<string, unknown>;

  const [date, setDate] = useState(booking.date);
  const [startTime, setStartTime] = useState(booking.startTime);
  const [slots, setSlots] = useState<SlotOption[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  const [customerName, setCustomerName] = useState(booking.customerName);
  const [customerPhone, setCustomerPhone] = useState(booking.customerPhone);
  const [note, setNote] = useState(booking.note ?? "");
  const [quantity, setQuantity] = useState(String(booking.quantity));

  const [childName, setChildName] = useState(String(bd.childName ?? ""));
  const [age, setAge] = useState(bd.age ? String(bd.age) : "");
  const [gender, setGender] = useState(String(bd.gender ?? ""));
  const [guests, setGuests] = useState(String(num(bd.guests) ?? ""));
  const [children, setChildren] = useState(String(num(bd.children) ?? ""));
  const [companions, setCompanions] = useState(String(num(bd.companions) ?? 0));
  const [people, setPeople] = useState(String(num(bd.people) ?? booking.quantity));

  const [amount, setAmount] = useState(String(booking.amount));
  const [amountTouched, setAmountTouched] = useState(false);
  const [paid, setPaid] = useState(String(booking.paidAmount));
  const [paymentMethod, setPaymentMethod] = useState(booking.paymentMethod ?? "");
  const [discountPercent, setDiscountPercent] = useState(booking.discountPercent ? String(booking.discountPercent) : "");
  const [discountCode, setDiscountCode] = useState(booking.discountCode ?? "");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const ageNum = Number.parseInt(age, 10);
  const isChild = Number.isInteger(ageNum) && ageNum < CHILD_AGE_LIMIT;

  /* ---------- نوبت‌های تاریخ انتخابی ---------- */
  useEffect(() => {
    if (kind === "camp") return;

    let active = true;
    const own = (s: { startTime: string }) => date === booking.date && s.startTime === booking.startTime;
    const url =
      kind === "birthday"
        ? `/api/birthdays/slots?branch=${encodeURIComponent(booking.branchSlug ?? "")}&date=${date}`
        : `/api/availability/slots?type=${kind}&id=${kind === "game" ? booking.gameId : booking.eventId}&date=${date}&admin=1`;

    setSlotsLoading(true);
    fetch(url, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;

        const raw: Record<string, unknown>[] = Array.isArray(d) ? d : (d.slots ?? []);
        const options: SlotOption[] = raw.map((s) => {
          const st = String(s.startTime);
          const et = String(s.endTime);
          const isOwn = own({ startTime: st });
          const base = `${st} – ${et}`;

          if (kind === "birthday") {
            const status = String(s.status);

            return { startTime: st, endTime: et, label: `${base}${isOwn ? " (نوبت فعلی)" : status === "full" ? " (رزرو شده)" : status === "past" ? " (گذشته)" : ""}`, disabled: !isOwn && status !== "available" };
          }

          const remaining = Number(s.remaining ?? 0);

          return { startTime: st, endTime: et, price: Number(s.price ?? 0), label: `${base} · ${isOwn ? "نوبت فعلی" : `جای خالی ${fa(Math.max(remaining, 0))}`}`, disabled: false };
        });

        // اگر نوبت فعلی دیگر در قوانین نیست، همچنان قابل مشاهده بماند
        if (date === booking.date && !options.some((o) => o.startTime === booking.startTime)) {
          options.unshift({ startTime: booking.startTime, endTime: booking.endTime, label: `${booking.startTime} – ${booking.endTime} (نوبت فعلی)`, disabled: false });
        }

        setSlots(options);
      })
      .catch(() => active && setSlots([]))
      .finally(() => active && setSlotsLoading(false));

    return () => {
      active = false;
    };
  }, [kind, date, booking.date, booking.startTime, booking.endTime, booking.gameId, booking.eventId, booking.branchSlug]);

  /* ---------- محاسبه‌ی مبلغ ---------- */
  const priced = kind === "game" || kind === "event";
  const qty = Number.parseInt(quantity, 10) || 0;
  const slotPrice = slots.find((s) => s.startTime === startTime)?.price;
  // اگر نوبت در قوانین فعلی نیست (رزرو قدیمی)، قیمت هر نفر از خودِ رزرو برآورد می‌شود
  const fallbackUnit = Math.round((booking.amount + (booking.discountAmount ?? 0)) / Math.max(booking.quantity, 1));
  const unit = priced ? (slotPrice ?? fallbackUnit) : null;
  const listAmount = priced ? (unit ?? 0) * qty : booking.amount + (booking.discountAmount ?? 0);
  const pct = Math.min(100, Math.max(0, Math.trunc(Number(discountPercent)) || 0));
  const afterPercent = listAmount - Math.floor((listAmount * pct) / 100);
  const preview = useDiscountPreview({
    code: discountCode,
    kind,
    amount: afterPercent,
    targetId: (kind === "game" ? booking.gameId : kind === "event" ? booking.eventId : undefined) ?? undefined,
    branch: booking.branchSlug ?? undefined,
  });
  const calculated = preview.final ?? afterPercent;

  const moved = date !== booking.date || startTime !== booking.startTime || qty !== booking.quantity;
  const discountChanged = pct !== (booking.discountPercent ?? 0) || discountCode.trim().toUpperCase() !== (booking.discountCode ?? "");

  // با عوض شدن نوبت، تعداد نفرات یا تخفیف، مبلغ کل دوباره حساب می‌شود، مگر مبلغ را دستی عوض کرده باشید
  useEffect(() => {
    if (!amountTouched && (moved || discountChanged)) setAmount(String(calculated));
  }, [amountTouched, moved, discountChanged, calculated]);

  const total = Number(amount) || 0;
  const paidNum = Number(paid) || 0;
  const remaining = Math.max(total - paidNum, 0);

  async function submit(event?: FormEvent, allowOverbook = false) {
    event?.preventDefault();
    setError("");

    const body: Record<string, unknown> = {
      customerName,
      customerPhone,
      note,
      date,
      startTime,
      amount: total,
      paidAmount: paidNum,
      paymentMethod,
      discountPercent: pct,
      discountCode: discountCode.trim(),
      listAmount,
      codeBase: afterPercent,
      allowOverbook: allowOverbook || undefined,
    };

    if (kind === "game" || kind === "event") body.quantity = Number(quantity);
    if (kind === "camp") body.people = Number(people);
    if (kind === "birthday") {
      Object.assign(body, { childName, age: ageNum || undefined, gender: gender || undefined });
      Object.assign(body, isChild ? { children: Number(children), companions: Number(companions) } : { guests: Number(guests) });
    }

    try {
      setBusy(true);
      const res = await fetch(`/api/bookings/${booking.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        if (data.code === "OVER_CAPACITY" && !allowOverbook) {
          if (await confirm(`${data.error} آیا مطمئن هستید که ذخیره شود؟`, { confirmLabel: "بله، ذخیره شود" })) await submit(undefined, true);

          return;
        }

        throw new Error(data.error || "خطا در ویرایش رزرو");
      }

      toast("رزرو ویرایش شد");
      onSaved();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در ویرایش رزرو");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ویرایش رزرو"
      style={{ position: "fixed", inset: 0, background: "rgba(10,20,35,.5)", zIndex: 1000, display: "grid", placeItems: "center", padding: "clamp(8px, 3vw, 16px)" }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={submit}
        style={{ background: "#fff", borderRadius: 16, width: "100%", maxWidth: 980, maxHeight: "92vh", overflow: "auto", padding: "clamp(14px, 4vw, 22px)", boxShadow: "0 30px 80px -30px rgba(0,0,0,.6)" }}
      >
        <h2 style={{ margin: "0 0 4px" }}>ویرایش رزرو</h2>
        <p style={{ margin: "0 0 14px", color: "#6b747d", fontSize: 13 }}>
          {booking.title} {booking.status === "CANCELLED" && "· (لغو شده)"}
        </p>

        <div className="crud-form-grid bf-3">
          <CrudField label={kind === "camp" ? "نام هماهنگ‌کننده" : "نام مشتری"}>
            <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} maxLength={100} required />
          </CrudField>
          <CrudField label={kind === "camp" ? "تلفن تماس" : "موبایل"}>
            <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} dir="ltr" inputMode="tel" />
          </CrudField>

          <CrudField label="تاریخ (شمسی)">
            <JalaliDateSelect value={date} onChange={setDate} yearsBefore={1} yearsAfter={1} />
          </CrudField>

          {kind === "camp" ? (
            <CrudField label="ساعت">
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} dir="ltr" />
            </CrudField>
          ) : (
            <CrudField label="ساعت">
              <select value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={slotsLoading}>
                {slots.length === 0 && <option value={startTime}>{slotsLoading ? "در حال دریافت..." : startTime}</option>}
                {slots.map((s) => (
                  <option key={s.startTime} value={s.startTime} disabled={s.disabled}>
                    {s.label}
                  </option>
                ))}
              </select>
            </CrudField>
          )}

          {(kind === "game" || kind === "event") && (
            <CrudField label="تعداد نفرات">
              <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} dir="ltr" />
            </CrudField>
          )}

          {kind === "camp" && (
            <CrudField label="تعداد نفرات">
              <input type="number" min={1} value={people} onChange={(e) => setPeople(e.target.value)} dir="ltr" />
            </CrudField>
          )}

          {kind === "birthday" && (
            <>
              <CrudField label="نام فرد متولد (اختیاری)">
                <input value={childName} onChange={(e) => setChildName(e.target.value)} maxLength={60} />
              </CrudField>
              <CrudField label="سن">
                <input type="number" min={1} max={99} value={age} onChange={(e) => setAge(e.target.value)} dir="ltr" />
              </CrudField>
              <CrudField label="جنسیت">
                <select value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="">—</option>
                  <option value="MALE">پسر / آقا</option>
                  <option value="FEMALE">دختر / خانم</option>
                </select>
              </CrudField>
              {isChild ? (
                <>
                  <CrudField label="تعداد کودک">
                    <input type="number" min={1} value={children} onChange={(e) => setChildren(e.target.value)} dir="ltr" />
                  </CrudField>
                  <CrudField label="تعداد همراه">
                    <input type="number" min={0} value={companions} onChange={(e) => setCompanions(e.target.value)} dir="ltr" />
                  </CrudField>
                </>
              ) : (
                <CrudField label="تعداد مهمان">
                  <input type="number" min={1} value={guests} onChange={(e) => setGuests(e.target.value)} dir="ltr" />
                </CrudField>
              )}
            </>
          )}
        </div>

        <CrudField label="توضیحات">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} />
        </CrudField>

        <div className="crud-form-grid bf-3">
          {priced && (
            <CrudField label="مبلغ بازی — هر نفر (از زمان‌بندی)">
              <input value={`${fa(unit ?? 0)} تومان`} readOnly tabIndex={-1} />
            </CrudField>
          )}
          <CrudField label="درصد تخفیف (٪)">
            <input type="number" min={0} max={100} value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} dir="ltr" placeholder="۰" />
          </CrudField>
          <CrudField label="کد تخفیف">
            <input value={discountCode} onChange={(e) => setDiscountCode(e.target.value.toUpperCase())} dir="ltr" placeholder="بدون کد" />
          </CrudField>
          <CrudField label={priced ? `مبلغ کل (${fa(qty)} نفر × ${fa(unit ?? 0)}${listAmount - calculated > 0 ? " − تخفیف" : ""})` : "مبلغ کل (تومان)"}>
            <input
              type="number"
              min={0}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setAmountTouched(true);
              }}
              dir="ltr"
            />
          </CrudField>
          <CrudField label="مبلغ پرداخت‌شده (تومان)">
            <input type="number" min={0} max={total} value={paid} onChange={(e) => setPaid(e.target.value)} dir="ltr" />
          </CrudField>
          <CrudField label="باقی‌مانده">
            <input readOnly tabIndex={-1} value={remaining > 0 ? `${fa(remaining)} تومان` : "تسویه شده"} style={{ color: remaining > 0 ? "#b42318" : "#0c8a50", fontWeight: 700 }} />
          </CrudField>
          <CrudField label="نوع پرداخت">
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
              <option value="">ثبت نشده</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>
              ))}
            </select>
          </CrudField>
        </div>

        <small className="bf-hint" style={{ color: "#6b747d" }}>
          {listAmount - calculated > 0 && <>تخفیف کل: <b>{fa(listAmount - calculated)}</b> تومان{preview.message ? ` — ${preview.message}` : ""}. </>}
          {calculated !== total && (
            <button
              type="button"
              className="crud-button crud-button--secondary"
              style={{ marginInlineEnd: 8 }}
              onClick={() => {
                setAmount(String(calculated));
                setAmountTouched(false);
              }}
            >
              محاسبه مجدد ({fa(calculated)} تومان)
            </button>
          )}
          {priced && unit === 0 && <span className="bf-warn">برای این نوبت در «زمان‌بندی» قیمتی ثبت نشده (۰ تومان). </span>}
          {kind === "birthday" && "پکیج‌ها و خدمات تولد از اینجا تغییر نمی‌کنند؛ مبلغ کل را در صورت تغییر تعداد نفرات، خودتان اصلاح کنید."}
        </small>

        {error && <div className="crud-alert crud-alert--error" role="alert">{error}</div>}

        <div className="crud-form-actions">
          <button type="submit" className="crud-button" disabled={busy}>{busy ? "در حال ذخیره..." : "ذخیره تغییرات"}</button>
          <button type="button" className="crud-button crud-button--secondary" onClick={onClose}>بستن</button>
        </div>
      </form>
    </div>
  );
}
