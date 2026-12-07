"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import "./student-discounts.css";

type Redemption = { id: number; usedDate: string; amount: number; redeemedByName: string; createdAt: string; note?: string | null };
type Student = {
  id: number; fullName: string; studentNumber: string; phone: string; university: string; note?: string | null;
  totalCredits: number; discountAmount: number; registeredByName: string; createdAt: string; redemptions: Redemption[];
};
type FormState = { fullName: string; studentNumber: string; phone: string; university: string; note: string };
const empty: FormState = { fullName: "", studentNumber: "", phone: "", university: "", note: "" };
const fa = (n: number) => n.toLocaleString("fa-IR");
const dateFa = (v: string) => new Intl.DateTimeFormat("fa-IR", { calendar: "persian", dateStyle: "medium", timeZone: "Asia/Tehran" }).format(new Date(v));
const dateTimeFa = (v: string) => new Intl.DateTimeFormat("fa-IR", { calendar: "persian", dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" }).format(new Date(v));

export default function StudentDiscountsClient() {
  const [students, setStudents] = useState<Student[]>([]);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<FormState>(empty);
  const [showForm, setShowForm] = useState(false);
  const [selected, setSelected] = useState<Student | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async (q = query) => {
    setLoading(true); setError("");
    try {
      const res = await fetch(`/api/admin/student-discounts?q=${encodeURIComponent(q)}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "دریافت اطلاعات ناموفق بود.");
      setStudents(data);
      if (selected) setSelected(data.find((s: Student) => s.id === selected.id) ?? null);
    } catch (e) { setError(e instanceof Error ? e.message : "خطا در دریافت اطلاعات"); }
    finally { setLoading(false); }
  }, [query, selected]);

  useEffect(() => { void load(""); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stats = useMemo(() => ({ count: students.length, used: students.reduce((n, s) => n + s.redemptions.length, 0), remaining: students.reduce((n, s) => n + s.totalCredits - s.redemptions.length, 0) }), [students]);

  async function createStudent(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError(""); setMessage("");
    try {
      const res = await fetch("/api/admin/student-discounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "ثبت دانشجو ناموفق بود.");
      setForm(empty); setShowForm(false); setMessage("اطلاعات دانشجو با موفقیت ثبت شد و ۵ اعتبار تخفیف برای او ایجاد شد.");
      await load(""); setSelected(data);
    } catch (e) { setError(e instanceof Error ? e.message : "خطا در ثبت اطلاعات"); }
    finally { setSaving(false); }
  }

  async function redeem(student: Student) {
    if (!confirm(`یک اعتبار ${fa(student.discountAmount)} تومانی برای ${student.fullName} مصرف شود؟`)) return;
    setRedeeming(true); setError(""); setMessage("");
    try {
      const res = await fetch(`/api/admin/student-discounts/${student.id}/redeem`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "ثبت مصرف اعتبار ناموفق بود.");
      setMessage("یک اعتبار تخفیف با موفقیت مصرف شد."); await load();
    } catch (e) { setError(e instanceof Error ? e.message : "خطا در ثبت مصرف تخفیف"); }
    finally { setRedeeming(false); }
  }

  return <main className="admin-content sd-page" dir="rtl">
    <div className="sd-heading"><div><h1>تخفیف دانشجویی</h1><p>ثبت دانشجو، بررسی اعتبار باقی‌مانده و ثبت مراجعه</p></div>
      <button className="sd-primary" onClick={() => { setShowForm(v => !v); setError(""); }}>{showForm ? "بستن فرم" : "+ ثبت دانشجو"}</button>
    </div>

    <div className="sd-stats">
      <div><span>دانشجویان ثبت‌شده</span><strong>{fa(stats.count)}</strong></div>
      <div><span>اعتبارهای مصرف‌شده</span><strong>{fa(stats.used)}</strong></div>
      <div><span>اعتبارهای باقی‌مانده</span><strong>{fa(stats.remaining)}</strong></div>
    </div>

    {error && <div className="sd-alert sd-error">{error}</div>}
    {message && <div className="sd-alert sd-success">{message}</div>}

    {showForm && <form className="sd-panel sd-form" onSubmit={createStudent}>
      <h2>ثبت اطلاعات دانشجو</h2>
      <div className="sd-fields">
        <label>نام و نام خانوادگی *<input required value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} /></label>
        <label>شماره دانشجویی *<input required value={form.studentNumber} onChange={e => setForm({ ...form, studentNumber: e.target.value })} /></label>
        <label>شماره تماس *<input required inputMode="tel" dir="ltr" placeholder="09123456789" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
        <label>نام دانشگاه *<input required value={form.university} onChange={e => setForm({ ...form, university: e.target.value })} /></label>
        <label className="sd-wide">توضیحات<textarea rows={2} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} /></label>
      </div>
      <div className="sd-form-footer"><span>۵ اعتبار × ۲۰۰٬۰۰۰ تومان · قابل استفاده تا پایان ۳۰ آذر ۱۴۰۵</span><button className="sd-primary" disabled={saving}>{saving ? "در حال ثبت..." : "ثبت دانشجو"}</button></div>
    </form>}

    <section className="sd-panel">
      <div className="sd-list-head"><h2>فهرست دانشجویان</h2><div className="sd-search"><input placeholder="جست‌وجو نام، شماره دانشجویی یا تماس..." value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") void load(); }} /><button onClick={() => void load()}>جست‌وجو</button></div></div>
      {loading ? <div className="sd-loading">در حال دریافت اطلاعات...</div> : students.length === 0 ? <div className="sd-empty">دانشجویی ثبت نشده است.</div> :
        <div className="sd-table-wrap"><table className="sd-table"><thead><tr><th>نام دانشجو</th><th>شماره دانشجویی</th><th>شماره تماس</th><th>دانشگاه</th><th>اعتبار باقی‌مانده</th><th>تاریخ ثبت</th><th></th></tr></thead><tbody>
          {students.map(s => <tr key={s.id} className={selected?.id === s.id ? "sd-selected" : ""}>
            <td>{s.fullName}</td><td dir="ltr">{s.studentNumber}</td><td dir="ltr">{s.phone}</td><td>{s.university}</td>
            <td><b className={s.totalCredits - s.redemptions.length ? "sd-credit" : "sd-zero"}>{fa(s.totalCredits - s.redemptions.length)} از {fa(s.totalCredits)}</b></td>
            <td>{dateTimeFa(s.createdAt)}</td><td><button className="sd-link" onClick={() => setSelected(s)}>جزئیات و مراجعه</button></td>
          </tr>)}
        </tbody></table></div>}
    </section>

    {selected && <section className="sd-panel sd-detail">
      <div className="sd-detail-head"><div><h2>{selected.fullName}</h2><p>{selected.university} · شماره دانشجویی: {selected.studentNumber}</p></div><button className="sd-close" onClick={() => setSelected(null)}>بستن</button></div>
      <div className="sd-detail-grid"><div><span>شماره تماس</span><b dir="ltr">{selected.phone}</b></div><div><span>اعتبار باقی‌مانده</span><b>{fa(Math.max(0, selected.totalCredits - selected.redemptions.length))} از {fa(selected.totalCredits)}</b></div><div><span>مبلغ هر تخفیف</span><b>{fa(selected.discountAmount)} تومان</b></div><div><span>ثبت‌کننده</span><b>{selected.registeredByName}</b></div><div><span>تاریخ ثبت</span><b>{dateTimeFa(selected.createdAt)}</b></div><div><span>توضیحات</span><b>{selected.note || "—"}</b></div></div>
      <div className="sd-redeem-row"><div><strong>ثبت مراجعه امروز</strong><p>در هر روز فقط یک اعتبار برای هر دانشجو قابل مصرف است.</p></div><button className="sd-primary" disabled={redeeming || selected.redemptions.length >= selected.totalCredits} onClick={() => void redeem(selected)}>{redeeming ? "در حال ثبت..." : "ثبت مصرف ۲۰۰٬۰۰۰ تومان"}</button></div>
      <h3>سوابق استفاده از تخفیف</h3>
      {selected.redemptions.length === 0 ? <div className="sd-empty">هنوز اعتباری مصرف نشده است.</div> : <div className="sd-table-wrap"><table className="sd-table"><thead><tr><th>تاریخ مراجعه</th><th>مبلغ تخفیف</th><th>پذیرش ثبت‌کننده</th><th>زمان ثبت</th></tr></thead><tbody>{selected.redemptions.map(r => <tr key={r.id}><td>{dateFa(r.usedDate)}</td><td>{fa(r.amount)} تومان</td><td>{r.redeemedByName}</td><td>{dateTimeFa(r.createdAt)}</td></tr>)}</tbody></table></div>}
    </section>}
  </main>;
}
