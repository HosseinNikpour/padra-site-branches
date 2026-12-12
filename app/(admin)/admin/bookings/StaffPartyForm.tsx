"use client";

import { useEffect, useState, type FormEvent } from "react";

import { CrudField } from "@/components/admin/crud/CrudPage";
import PaymentFields from "./PaymentFields";
import { useDiscountPreview } from "./useDiscountPreview";
import JalaliDateSelect from "@/components/staff/JalaliDateSelect";
import { useFeedback } from "@/components/ui/Feedback";
import { businessNow } from "@/lib/availability";
import { CHILD_AGE_LIMIT, countsFor, lineAmount, modeOf, type Counts, type PricingMode } from "@/lib/birthday-pricing";

type Pkg = { id: number; name: string; price: number; pricingMode: PricingMode };
type Options = { games: Pkg[]; content: Pkg[]; cake: Pkg[]; extras: Pkg[] };
type Slot = { startTime: string; endTime: string; status: "available" | "full" | "past" };
type Branch = { slug: string; name: string };

const EMPTY: Options = { games: [], content: [], cake: [], extras: [] };
const fa = (n: number) => n.toLocaleString("fa-IR");
const UNIT: Record<PricingMode, string> = { FIXED: "", PER_CHILD: " / هر نفر", PER_PERSON: " / هر نفر", PER_COMPANION: " / هر همراه" };

const priceOf = (kind: "GAME" | "CONTENT" | "CAKE" | "EXTRA", p: Pkg) =>
  `${fa(p.price)} تومان${UNIT[modeOf(kind, p.pricingMode)]}`;

/** ثبت حضوری تولد یا اردو توسط پرسنل؛ بدون پرداخت آنلاین و بلافاصله قطعی. */
export default function StaffPartyForm({ mode, onCreated, onClose }: { mode: "birthday" | "camp"; onCreated: () => void; onClose: () => void }) {
  const { toast } = useFeedback();
  const camp = mode === "camp";

  // شعبه از روی حساب کاربر تشخیص داده می‌شود و انتخابی نیست
  const [branchInfo, setBranchInfo] = useState<Branch | null>(null);
  const [branchLoaded, setBranchLoaded] = useState(false);
  const branch = branchInfo?.slug ?? "";
  const [options, setOptions] = useState<Options>(EMPTY);
  const [date, setDate] = useState(() => businessNow().date);

  const [slots, setSlots] = useState<Slot[]>([]);
  const [startTime, setStartTime] = useState("");

  const [childName, setChildName] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("");
  const [guests, setGuests] = useState("");
  const [children, setChildren] = useState("");
  const [companions, setCompanions] = useState("0");
  const [people, setPeople] = useState("");

  const [gameId, setGameId] = useState("");
  const [contentId, setContentId] = useState("");
  const [cakeId, setCakeId] = useState("");
  const [extraIds, setExtraIds] = useState<number[]>([]);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [note, setNote] = useState("");
  const [discountCode, setDiscountCode] = useState("");
  const [paidInput, setPaidInput] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [discountPercent, setDiscountPercent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/bookings/staff", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setBranchInfo(d.branch ?? null);
        if (!d.branch) setError(d.error || "هیچ شعبه‌ی فعالی تعریف نشده است.");
      })
      .catch(() => setError("دریافت اطلاعات شعبه ممکن نشد"))
      .finally(() => setBranchLoaded(true));
  }, []);

  useEffect(() => {
    if (!branch) return;
    setGameId("");
    setContentId("");
    setCakeId("");
    setExtraIds([]);

    fetch(`/api/birthdays/options?branch=${encodeURIComponent(branch)}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || `خطای سرور (${r.status})`);

        const next: Options = { games: d.games ?? [], content: d.content ?? [], cake: d.cake ?? [], extras: d.extras ?? [] };
        setOptions(next);
        setGameId(next.games[0] ? String(next.games[0].id) : "");
        setError("");
      })
      .catch((e: Error) => {
        setOptions(EMPTY);
        setError(`دریافت پکیج‌ها ممکن نشد: ${e.message}`);
      });
  }, [branch]);

  useEffect(() => {
    setStartTime("");
    setSlots([]);
    if (camp || !branch || !date) return;

    let active = true;
    fetch(`/api/birthdays/slots?branch=${encodeURIComponent(branch)}&date=${date}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => active && setSlots(Array.isArray(d.slots) ? d.slots : []))
      .catch(() => active && setSlots([]));

    return () => {
      active = false;
    };
  }, [camp, branch, date]);

  /* ---------- پیش‌نمایش مبلغ (سرور دوباره حساب می‌کند) ---------- */
  const ageNum = Number.parseInt(age, 10);
  const ageValid = Number.isInteger(ageNum) && ageNum >= 1 && ageNum <= 99;
  const isChild = ageValid && ageNum < CHILD_AGE_LIMIT;
  const n = (v: string) => Number.parseInt(v, 10) || 0;

  const counts: Counts = camp
    ? { children: n(people), companions: 0, all: n(people) }
    : ageValid
      ? countsFor(ageNum, n(guests), n(children), n(companions))
      : { children: 0, companions: 0, all: 0 };

  const game = options.games.find((p) => String(p.id) === gameId) ?? null;
  const content = options.content.find((p) => String(p.id) === contentId) ?? null;
  const cake = camp ? null : options.cake.find((p) => String(p.id) === cakeId) ?? null;
  const visibleExtras = options.extras.filter((p) => !(modeOf("EXTRA", p.pricingMode) === "PER_COMPANION" && (camp || (ageValid && !isChild))));
  const chosenExtras = visibleExtras.filter((p) => extraIds.includes(p.id) && !(modeOf("EXTRA", p.pricingMode) === "PER_COMPANION" && counts.companions < 1));

  const total =
    (game ? lineAmount(game.price, "PER_CHILD", counts) : 0) +
    (content ? content.price : 0) +
    (cake ? lineAmount(cake.price, "PER_PERSON", counts) : 0) +
    chosenExtras.reduce((sum, p) => sum + lineAmount(p.price, modeOf("EXTRA", p.pricingMode), counts), 0);

  const pct = Math.min(100, Math.max(0, Math.trunc(Number(discountPercent)) || 0));
  const afterPercent = total - Math.floor((total * pct) / 100);
  const preview = useDiscountPreview({ code: discountCode, kind: mode, amount: afterPercent, branch });
  const payable = preview.final ?? afterPercent;
  const discountSum = total - payable;

  function toggleExtra(id: number) {
    setExtraIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");

    if (!branch) return setError("حساب شما به شعبه‌ای متصل نیست");
    if (customerName.trim().length < 2) return setError(camp ? "نام هماهنگ‌کننده را وارد کنید" : "نام مشتری را وارد کنید");
    if (!game) return setError("پکیج را انتخاب کنید");
    if ((paidInput === null ? payable : Number(paidInput) || 0) > 0 && !paymentMethod) return setError("نوع پرداخت را انتخاب کنید");

    const body: Record<string, unknown> = {
      type: mode,
      date,
      packageId: game.id,
      contentId: content?.id ?? null,
      extraIds: chosenExtras.map((p) => p.id),
      customerName,
      customerPhone,
      note,
      discountCode: discountCode.trim() || undefined,
      discountPercent: pct || undefined,
      paidAmount: paidInput === null ? undefined : Number(paidInput) || 0,
      paymentMethod: paymentMethod || undefined,
    };

    if (camp) {
      if (!startTime) return setError("ساعت را وارد کنید");
      if (!customerPhone.trim()) return setError("تلفن تماس را وارد کنید");
      if (n(people) < 1) return setError("تعداد نفرات را وارد کنید");
      Object.assign(body, { startTime, people: n(people) });
    } else {
      if (!startTime) return setError("ساعت را انتخاب کنید");
      if (!ageValid) return setError("سن فرد متولد را وارد کنید");
      Object.assign(body, {
        startTime,
        childName,
        age: ageNum,
        gender,
        cakeId: cake?.id ?? null,
        ...(isChild ? { children: n(children), companions: n(companions) } : { guests: n(guests) }),
      });
    }

    try {
      setBusy(true);
      const response = await fetch("/api/bookings/staff", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) throw new Error(data.error || "خطا در ثبت رزرو");

      toast(`${camp ? "اردو" : "تولد"} ثبت شد — مبلغ: ${fa(data.amount ?? total)} تومان — کد رهگیری: ${data.trackingCode}`, "success");
      setChildName("");
      setAge("");
      setGuests("");
      setChildren("");
      setCompanions("0");
      setPeople("");
      setCustomerName("");
      setCustomerPhone("");
      setNote("");
      setDiscountCode("");
      setDiscountPercent("");
      setPaidInput(null);
      setPaymentMethod("");
      setStartTime("");
      setExtraIds([]);
      onCreated();

      if (!camp) {
        const refreshed = await fetch(`/api/birthdays/slots?branch=${encodeURIComponent(branch)}&date=${date}`, { cache: "no-store" }).then((r) => r.json());
        setSlots(Array.isArray(refreshed.slots) ? refreshed.slots : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ثبت رزرو");
    } finally {
      setBusy(false);
    }
  }

  const select = (value: string, set: (v: string) => void, items: Pkg[], kind: "GAME" | "CONTENT" | "CAKE", empty?: string) => (
    <select value={value} onChange={(e) => set(e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {items.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name} — {priceOf(kind, p)}
        </option>
      ))}
    </select>
  );

  return (
    <form onSubmit={submit}>
      {branchInfo && (
        <p style={{ margin: "0 0 10px" }}>
          ثبت در: <strong>{branchInfo.name}</strong>
        </p>
      )}

      <div className="crud-form-grid bf-3">
        <CrudField label="تاریخ (شمسی)">
          <JalaliDateSelect value={date} onChange={setDate} yearsBefore={0} yearsAfter={1} />
        </CrudField>

        {camp ? (
          <CrudField label="ساعت">
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} dir="ltr" />
          </CrudField>
        ) : (
          <CrudField label="ساعت">
            <select value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={!slots.length}>
              <option value="">{slots.length ? "انتخاب کنید" : "در حال دریافت..."}</option>
              {slots.map((s) => (
                <option key={s.startTime} value={s.startTime} disabled={s.status !== "available"}>
                  {s.startTime} – {s.endTime}{s.status === "full" ? " (رزرو شده)" : s.status === "past" ? " (گذشته)" : ""}
                </option>
              ))}
            </select>
          </CrudField>
        )}

        <CrudField label={camp ? "نام هماهنگ‌کننده" : "نام مشتری"}>
          <input value={customerName} onChange={(e) => setCustomerName(e.target.value)} maxLength={100} required />
        </CrudField>

        <CrudField label={camp ? "تلفن تماس" : "موبایل (اختیاری)"}>
          <input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} inputMode="tel" dir="ltr" placeholder="09123456789" />
        </CrudField>

        {camp ? (
          <CrudField label="تعداد نفرات">
            <input type="number" min={1} value={people} onChange={(e) => setPeople(e.target.value)} dir="ltr" />
          </CrudField>
        ) : (
          <>
            <CrudField label="نام فرد متولد (اختیاری)">
              <input value={childName} onChange={(e) => setChildName(e.target.value)} maxLength={60} />
            </CrudField>
            <CrudField label="سن">
              <input type="number" min={1} max={99} value={age} onChange={(e) => setAge(e.target.value)} dir="ltr" />
            </CrudField>
            <CrudField label="جنسیت">
              <select value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">انتخاب کنید</option>
                <option value="MALE">پسر / آقا</option>
                <option value="FEMALE">دختر / خانم</option>
              </select>
            </CrudField>
            {!ageValid ? null : isChild ? (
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

        <CrudField label="پکیج (از پکیج‌های تولد)">
          {select(gameId, setGameId, options.games, "GAME")}
          {branchInfo && options.games.length === 0 && !error && (
            <small style={{ color: "#b42318" }}>
              برای «{branchInfo.name}» پکیج بازی‌ای تعریف نشده یا غیرفعال است. در «پکیج‌های تولد» پکیجی با شعبه‌ی «{branchInfo.name}» یا «همه‌ی شعبه‌ها» بسازید.
            </small>
          )}
        </CrudField>
        <CrudField label="تولید محتوا (اختیاری)">{select(contentId, setContentId, options.content, "CONTENT", "بدون تولید محتوا")}</CrudField>
        {!camp && <CrudField label="سرویس کیک (اختیاری)">{select(cakeId, setCakeId, options.cake, "CAKE", "بدون سرویس کیک")}</CrudField>}
      </div>

      {visibleExtras.length > 0 && (
        <CrudField label="خدمات اضافه (اختیاری)">
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px" }}>
            {visibleExtras.map((p) => {
              const needs = modeOf("EXTRA", p.pricingMode) === "PER_COMPANION" && counts.companions < 1;

              return (
                <label key={p.id} className="crud-checkbox" style={{ opacity: needs ? 0.5 : 1 }}>
                  <input
                    type="checkbox"
                    style={{ width: 16, height: 16, minHeight: 0, padding: 0, flex: "none" }}
                    checked={extraIds.includes(p.id)}
                    disabled={needs}
                    onChange={() => toggleExtra(p.id)}
                  />{" "}
                  {p.name} — {priceOf("EXTRA", p)}
                </label>
              );
            })}
          </div>
        </CrudField>
      )}

      <CrudField label="درصد تخفیف (٪)">
        <input type="number" min={0} max={100} value={discountPercent} onChange={(e) => setDiscountPercent(e.target.value)} dir="ltr" placeholder="مثلاً ۱۰" />
      </CrudField>

      <CrudField label="کد تخفیف (اختیاری)">
        <input value={discountCode} onChange={(e) => setDiscountCode(e.target.value)} dir="ltr" placeholder="مثلاً PDR12345" />
      </CrudField>

      <PaymentFields total={payable} paidInput={paidInput} onPaidChange={setPaidInput} method={paymentMethod} onMethodChange={setPaymentMethod} message={discountSum > 0 ? `تخفیف کل: ${discountSum.toLocaleString("fa-IR")} تومان${preview.message ? ` — ${preview.message}` : ""}` : preview.message} />

      <CrudField label="توضیحات (اختیاری)">
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} placeholder={camp ? "مثلاً: اردوی مدرسه، ناهار هماهنگ شده" : "مثلاً: پرداخت نقدی، درخواست دکور"} />
      </CrudField>

      <p style={{ margin: "8px 0" }}>
        <small style={{ display: "block", color: "#7b8da3" }}>پرداخت آنلاین ندارد؛ رزرو بلافاصله قطعی می‌شود. اگر کد تخفیف وارد کنید، مبلغ نهایی در سرور محاسبه می‌شود.</small>
      </p>

      {error && (
        <div className="crud-alert crud-alert--error" role="alert">
          {error}
        </div>
      )}

      <div className="crud-form-actions">
        <button type="submit" className="crud-button" disabled={busy || !branchLoaded || !branch}>
          {busy ? "در حال ثبت..." : camp ? "ثبت اردو" : "ثبت تولد"}
        </button>
        <button type="button" className="crud-button crud-button--secondary" onClick={onClose}>
          بستن
        </button>
      </div>
    </form>
  );
}
