"use client";

import { useEffect, useState } from "react";

import JalaliDateSelect from "@/components/staff/JalaliDateSelect";
import { useFeedback } from "@/components/ui/Feedback";
import { businessNow } from "@/lib/availability";

type Code = {
  id: number;
  code: string;
  title: string | null;
  type: "PERCENT" | "FIXED";
  value: number;
  maxDiscount: number | null;
  minAmount: number | null;
  maxUses: number | null;
  startsAt: string | null;
  expiresAt: string | null;
  kinds: string[];
  branchId: number | null;
  branch: { name: string } | null;
  isActive: boolean;
  uses: number;
  totalDiscount: number;
};

const KINDS = [
  ["game", "بازی"],
  ["event", "ایونت"],
  ["birthday", "تولد"],
  ["camp", "اردو"],
] as const;

const fa = (n: number) => n.toLocaleString("fa-IR");
const today = () => businessNow().date;

const EMPTY = {
  code: "", title: "", type: "PERCENT", value: "", maxDiscount: "", minAmount: "", maxUses: "",
  kinds: ["game", "event", "birthday", "camp"] as string[], branchId: "", isActive: true,
  hasStart: false, startsAt: today(), hasEnd: false, expiresAt: today(),
};

const dateOf = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" }) : "");

export default function DiscountCodesPage() {
  const { confirm: confirmDialog, toast } = useFeedback();
  const [list, setList] = useState<Code[]>([]);
  const [branches, setBranches] = useState<{ id: number; name: string }[]>([]);
  const [myBranchId, setMyBranchId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");

  async function load() {
    try {
      const res = await fetch("/api/discount-codes", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data)) throw new Error(data?.error ?? `خطای سرور (${res.status})`);
      setList(data);
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "خطا در دریافت کدها");
    }
  }

  useEffect(() => {
    load();
    fetch("/api/branches").then((r) => r.json()).then((d) => Array.isArray(d) && setBranches(d)).catch(() => {});
    fetch("/api/auth/me").then((r) => r.json()).then((d) => setMyBranchId(d?.me?.branchId ?? null)).catch(() => {});
  }, []);

  const set = (key: keyof typeof EMPTY, value: unknown) => setForm((f) => ({ ...f, [key]: value }));

  function randomCode() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    set("code", "PDR" + Array.from({ length: 5 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join(""));
  }

  function edit(c: Code) {
    setEditingId(c.id);
    setForm({
      code: c.code, title: c.title ?? "", type: c.type, value: String(c.value),
      maxDiscount: c.maxDiscount ? String(c.maxDiscount) : "", minAmount: c.minAmount ? String(c.minAmount) : "",
      maxUses: c.maxUses ? String(c.maxUses) : "", kinds: c.kinds, branchId: c.branchId ? String(c.branchId) : "",
      isActive: c.isActive, hasStart: !!c.startsAt, startsAt: dateOf(c.startsAt) || today(),
      hasEnd: !!c.expiresAt, expiresAt: dateOf(c.expiresAt) || today(),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function reset() {
    setEditingId(null);
    setForm({ ...EMPTY });
  }

  async function save() {
    setSaving(true);
    try {
      const body = {
        ...form,
        startsAt: form.hasStart ? form.startsAt : null,
        expiresAt: form.hasEnd ? form.expiresAt : null,
      };
      const res = await fetch(editingId ? `/api/discount-codes/${editingId}` : "/api/discount-codes", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "خطا در ذخیره");
      toast(editingId ? "کد ویرایش شد" : "کد ساخته شد");
      reset();
      await load();
    } catch (e) {
      toast(e instanceof Error ? e.message : "خطا در ذخیره");
    } finally {
      setSaving(false);
    }
  }

  async function remove(c: Code) {
    if (!(await confirmDialog(`کد «${c.code}» حذف شود؟`, { danger: true }))) return;
    const res = await fetch(`/api/discount-codes/${c.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return toast(data.error || "خطا در حذف");
    toast("کد حذف شد");
    await load();
  }

  const box = { border: "1px solid #dce3e8", borderRadius: 12, padding: 18, background: "#fff", marginBottom: 12 } as const;
  const input = { width: "100%", padding: "11px 13px", border: "1px solid #dce3e8", borderRadius: 9, background: "#fbfcfd", font: "inherit", fontSize: 13 } as const;
  const lab = { display: "flex", flexDirection: "column", gap: 6, fontSize: 12, fontWeight: 700, color: "#3e444b" } as const;
  const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12 } as const;
  const check = { display: "inline-flex", gap: 6, alignItems: "center", marginInlineEnd: 14 } as const;
  const smallBox = { width: 16, height: 16, minHeight: 0, padding: 0, flex: "none" } as const;

  return (
    <div style={{ padding: 24, maxWidth: 980 }}>
      <h1>کدهای تخفیف</h1>
      <p style={{ color: "#6b747d" }}>
        کد تخفیف روی رزرو بازی، ایونت، تولد و اردو (هم آنلاین و هم حضوری) قابل استفاده است.
        برای هر بازی یا ایونت، اجازه‌ی استفاده از کد را در «زمان‌بندی» تنظیم کنید.
      </p>

      {loadError && <div style={{ ...box, borderColor: "#f1b6b6", background: "#fff0f0", color: "#b42318" }}>{loadError}</div>}

      <div style={box}>
        <h3>{editingId ? "ویرایش کد" : "کد جدید"}</h3>
        <div style={grid}>
          <label style={lab}>کد (انگلیسی)
            <div style={{ display: "flex", gap: 6 }}>
              <input style={{ ...input, textTransform: "uppercase" }} dir="ltr" value={form.code} onChange={(e) => set("code", e.target.value.toUpperCase())} />
              <button type="button" onClick={randomCode} style={{ whiteSpace: "nowrap" }}>ساخت تصادفی</button>
            </div>
          </label>
          <label style={lab}>توضیح داخلی (اختیاری)
            <input style={input} value={form.title} onChange={(e) => set("title", e.target.value)} />
          </label>
          <label style={lab}>نوع تخفیف
            <select style={input} value={form.type} onChange={(e) => set("type", e.target.value)}>
              <option value="PERCENT">درصدی</option>
              <option value="FIXED">مبلغ ثابت (تومان)</option>
            </select>
          </label>
          <label style={lab}>{form.type === "PERCENT" ? "درصد تخفیف (۱ تا ۱۰۰)" : "مبلغ تخفیف (تومان)"}
            <input style={input} type="number" min={1} value={form.value} onChange={(e) => set("value", e.target.value)} />
          </label>
          {form.type === "PERCENT" && (
            <label style={lab}>سقف مبلغ تخفیف (تومان، اختیاری)
              <input style={input} type="number" min={0} value={form.maxDiscount} onChange={(e) => set("maxDiscount", e.target.value)} />
            </label>
          )}
          <label style={lab}>حداقل مبلغ رزرو (تومان، اختیاری)
            <input style={input} type="number" min={0} value={form.minAmount} onChange={(e) => set("minAmount", e.target.value)} />
          </label>
          <label style={lab}>حداکثر دفعات استفاده (خالی = نامحدود)
            <input style={input} type="number" min={0} value={form.maxUses} onChange={(e) => set("maxUses", e.target.value)} />
          </label>
          {myBranchId === null && (
            <label style={lab}>شعبه
              <select style={input} value={form.branchId} onChange={(e) => set("branchId", e.target.value)}>
                <option value="">همه‌ی شعبه‌ها</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
          )}
        </div>

        <div style={{ marginTop: 14 }}>
          <b style={{ fontSize: 12 }}>قابل استفاده برای: </b>
          {KINDS.map(([k, label]) => (
            <label key={k} style={check}>
              <input type="checkbox" style={smallBox} checked={form.kinds.includes(k)} onChange={(e) => set("kinds", e.target.checked ? [...form.kinds, k] : form.kinds.filter((x) => x !== k))} />
              {label}
            </label>
          ))}
        </div>

        <div style={{ marginTop: 12, display: "flex", gap: 22, flexWrap: "wrap" }}>
          <div>
            <label style={check}><input type="checkbox" style={smallBox} checked={form.hasStart} onChange={(e) => set("hasStart", e.target.checked)} /> تاریخ شروع دارد</label>
            {form.hasStart && <JalaliDateSelect value={form.startsAt} onChange={(v) => set("startsAt", v)} yearsBefore={0} yearsAfter={2} />}
          </div>
          <div>
            <label style={check}><input type="checkbox" style={smallBox} checked={form.hasEnd} onChange={(e) => set("hasEnd", e.target.checked)} /> تاریخ انقضا دارد</label>
            {form.hasEnd && <JalaliDateSelect value={form.expiresAt} onChange={(v) => set("expiresAt", v)} yearsBefore={0} yearsAfter={2} />}
          </div>
        </div>

        <label style={{ ...check, marginTop: 12 }}>
          <input type="checkbox" style={smallBox} checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} /> فعال
        </label>
        <div style={{ marginTop: 8 }}>
          <button type="button" onClick={save} disabled={saving} style={{ padding: "9px 22px", marginInlineEnd: 8 }}>
            {saving ? "در حال ذخیره..." : "ذخیره"}
          </button>
          {editingId && <button type="button" onClick={reset} style={{ padding: "9px 22px" }}>انصراف</button>}
        </div>
      </div>

      {list.length === 0 && !loadError && <p style={{ color: "#6b747d" }}>هنوز کدی ثبت نشده است.</p>}
      {list.map((c) => (
        <div key={c.id} style={{ ...box, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", opacity: c.isActive ? 1 : 0.55 }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <b dir="ltr" style={{ fontSize: 17 }}>{c.code}</b>{" "}
            <span>{c.type === "PERCENT" ? `${fa(c.value)}٪` : `${fa(c.value)} تومان`}{c.maxDiscount ? ` (سقف ${fa(c.maxDiscount)})` : ""}</span>
            <div style={{ color: "#6b747d", fontSize: 12 }}>
              {c.title ? `${c.title} · ` : ""}
              {c.branch?.name ?? "همه‌ی شعبه‌ها"} · {c.kinds.map((k) => KINDS.find((x) => x[0] === k)?.[1]).join("، ")}
              {c.minAmount ? ` · حداقل ${fa(c.minAmount)}` : ""}
              {c.expiresAt ? ` · تا ${new Date(c.expiresAt).toLocaleDateString("fa-IR")}` : ""}
            </div>
            <div style={{ fontSize: 12 }}>
              استفاده: <b>{fa(c.uses)}</b>{c.maxUses ? ` از ${fa(c.maxUses)}` : ""} · مجموع تخفیف: <b>{fa(c.totalDiscount)}</b> تومان
            </div>
          </div>
          <button type="button" onClick={() => edit(c)}>ویرایش</button>
          <button type="button" onClick={() => remove(c)}>حذف</button>
        </div>
      ))}
    </div>
  );
}
