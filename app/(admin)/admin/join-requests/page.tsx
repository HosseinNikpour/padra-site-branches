"use client";

import { useEffect, useMemo, useState } from "react";
import { useFeedback } from "@/components/ui/Feedback";
import { AGE_RANGES, GROUP_TYPES, MAX_PARTY, STATUS, slotLabel } from "@/lib/join";

type Req = {
  id: number;
  activity: string;
  branchId: number | null;
  branch: { name: string } | null;
  name: string;
  phone: string;
  partySize: number;
  groupType: string;
  ageRanges: string[];
  slots: string[];
  acceptMixedAges: boolean;
  acceptMixedGender: boolean;
  note: string | null;
  source: string | null;
  status: string;
  groupLabel: string | null;
  adminNote: string | null;
  createdAt: string;
};

const fa = (n: number) => n.toLocaleString("fa-IR");

/** بازه‌های مشترک دو درخواست */
const shared = (a: Req, b: Req) => a.slots.filter((s) => b.slots.includes(s));

/** اگر هرکدام فقط با رده‌ی سنی خودش راحت است، رده‌ها باید حداقل یک اشتراک داشته باشند */
const ageOk = (a: Req, b: Req) => (a.acceptMixedAges && b.acceptMixedAges) || a.ageRanges.some((x) => b.ageRanges.includes(x));

export default function JoinRequestsPage() {
  const { confirm: confirmDialog, toast } = useFeedback();
  const [list, setList] = useState<Req[]>([]);
  const [error, setError] = useState("");
  const [branch, setBranch] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, { groupLabel: string; adminNote: string }>>({});

  async function load() {
    try {
      const res = await fetch("/api/join-requests", { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !Array.isArray(data)) {
        setError(data?.error ?? `خطای سرور (${res.status})`);
        return;
      }
      setError("");
      setList(data);
    } catch {
      setError("ارتباط با سرور برقرار نشد");
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function patch(id: number, body: Record<string, unknown>, silent = false) {
    const res = await fetch(`/api/join-requests/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast(data.error || "خطا در ذخیره");
      return false;
    }
    if (!silent) toast("ذخیره شد");
    return true;
  }

  async function remove(r: Req) {
    if (!(await confirmDialog(`درخواست «${r.name}» حذف شود؟`, { danger: true }))) return;
    const res = await fetch(`/api/join-requests/${r.id}`, { method: "DELETE" });
    if (!res.ok) return toast("خطا در حذف");
    toast("حذف شد");
    await load();
  }

  async function addToGroup(base: Req, other: Req) {
    const label = base.groupLabel || `گروه ${base.id}`;
    const ok = (await patch(base.id, { groupLabel: label, status: "GROUPED" }, true)) && (await patch(other.id, { groupLabel: label, status: "GROUPED" }, true));
    if (ok) toast(`هر دو در «${label}» قرار گرفتند`);
    await load();
  }

  const branches = useMemo(() => [...new Set(list.map((r) => r.branch?.name).filter(Boolean))] as string[], [list]);

  const filtered = list.filter(
    (r) =>
      (!branch || r.branch?.name === branch) &&
      (!status || r.status === status) &&
      (!q || r.name.includes(q) || r.phone.includes(q) || (r.groupLabel ?? "").includes(q))
  );

  /** مجموع نفرات هر گروه */
  const groups = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of list) if (r.groupLabel && r.status !== "CANCELLED") map.set(r.groupLabel, (map.get(r.groupLabel) ?? 0) + r.partySize);
    return [...map.entries()];
  }, [list]);

  function exportCsv() {
    const head = ["نام", "موبایل", "شعبه", "تعداد", "ترکیب", "رده سنی", "بازه‌ها", "وضعیت", "گروه", "یادداشت", "تاریخ ثبت"];
    const rows = filtered.map((r) => [
      r.name, r.phone, r.branch?.name ?? "", r.partySize, GROUP_TYPES[r.groupType] ?? r.groupType,
      r.ageRanges.map((a) => AGE_RANGES[a] ?? a).join(" / "), r.slots.map(slotLabel).join(" ، "),
      STATUS[r.status] ?? r.status, r.groupLabel ?? "", (r.note ?? "").replace(/\n/g, " "), new Date(r.createdAt).toLocaleString("fa-IR"),
    ]);
    const csv = [head, ...rows].map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "join-requests.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const box = { border: "1px solid #dce3e8", borderRadius: 12, padding: 16, background: "#fff", marginBottom: 12 } as const;
  const input = { padding: "8px 11px", border: "1px solid #dce3e8", borderRadius: 8, font: "inherit", fontSize: 13 } as const;
  const chip = { display: "inline-block", background: "#eef3f7", borderRadius: 20, padding: "0 10px", fontSize: 12, margin: "2px 0 2px 4px" } as const;

  return (
    <div style={{ padding: 24, maxWidth: 1000 }}>
      <h1>درخواست‌های همگروهی (لیزرتگ)</h1>
      <p style={{ color: "#6b747d" }}>
        لینک فرم برای اینستاگرام: <b dir="ltr">/laser-tag?src=instagram</b> (برای شعبه مشخص: <b dir="ltr">&amp;branch=hamila</b>)
      </p>

      {error && <div style={{ ...box, borderColor: "#f1b6b6", background: "#fff0f0", color: "#b42318" }}>{error}</div>}

      {groups.length > 0 && (
        <div style={box}>
          <b>گروه‌ها: </b>
          {groups.map(([label, total]) => (
            <span key={label} style={{ ...chip, background: total >= MAX_PARTY ? "#d8f5e3" : "#fff3d6" }}>
              {label}: {fa(total)} از {fa(MAX_PARTY)} نفر
            </span>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        <input style={input} placeholder="جستجو: نام، موبایل یا گروه" value={q} onChange={(e) => setQ(e.target.value)} />
        <select style={input} value={branch} onChange={(e) => setBranch(e.target.value)}>
          <option value="">همه شعبه‌ها</option>
          {branches.map((b) => <option key={b} value={b}>{b}</option>)}
        </select>
        <select style={input} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">همه وضعیت‌ها</option>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button type="button" onClick={exportCsv} style={{ padding: "8px 16px" }}>خروجی اکسل (CSV)</button>
        <span style={{ alignSelf: "center", color: "#6b747d" }}>{fa(filtered.length)} درخواست</span>
      </div>

      {filtered.map((r) => {
        const draft = drafts[r.id] ?? { groupLabel: r.groupLabel ?? "", adminNote: r.adminNote ?? "" };
        const suggestions =
          open === r.id
            ? list
                .filter((b) => b.id !== r.id && b.branchId === r.branchId && b.status !== "CANCELLED" && (b.status !== "GROUPED" || (!!r.groupLabel && b.groupLabel === r.groupLabel)) && ageOk(r, b) && shared(r, b).length > 0)
                .sort((a, b) => shared(r, b).length - shared(r, a).length)
            : [];

        return (
          <div key={r.id} style={{ ...box, opacity: r.status === "CANCELLED" ? 0.55 : 1 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <b style={{ fontSize: 16 }}>{r.name}</b>
              <a href={`tel:${r.phone}`} dir="ltr" style={{ color: "#1769ff" }}>{r.phone}</a>
              <span style={chip}>{r.branch?.name ?? "—"}</span>
              <span style={{ ...chip, background: "#dff0ff" }}>{fa(r.partySize)} نفر</span>
              <span style={chip}>{GROUP_TYPES[r.groupType] ?? r.groupType}</span>
              {r.source && <span style={chip}>{r.source}</span>}
              <span style={{ marginInlineStart: "auto", color: "#6b747d", fontSize: 12 }}>{new Date(r.createdAt).toLocaleString("fa-IR")}</span>
            </div>

            <div style={{ marginTop: 6 }}>
              {r.ageRanges.map((a) => <span key={a} style={chip}>{AGE_RANGES[a] ?? a}</span>)}
              {!r.acceptMixedAges && <span style={{ ...chip, background: "#ffe3e3" }}>فقط رده سنی خودش</span>}
              {!r.acceptMixedGender && <span style={{ ...chip, background: "#ffe3e3" }}>گروه مختلط نه</span>}
            </div>
            <div style={{ marginTop: 4, fontSize: 13, color: "#3e444b" }}>
              <b>بازه‌ها ({fa(r.slots.length)}): </b>
              {r.slots.map(slotLabel).join(" ، ")}
            </div>
            {r.note && <div style={{ marginTop: 4, fontSize: 13 }}>توضیح مشتری: {r.note}</div>}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
              <select style={input} value={r.status} onChange={async (e) => { if (await patch(r.id, { status: e.target.value })) await load(); }}>
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input style={{ ...input, width: 140 }} placeholder="برچسب گروه" value={draft.groupLabel} onChange={(e) => setDrafts({ ...drafts, [r.id]: { ...draft, groupLabel: e.target.value } })} />
              <input style={{ ...input, flex: 1, minWidth: 160 }} placeholder="یادداشت مدیریت" value={draft.adminNote} onChange={(e) => setDrafts({ ...drafts, [r.id]: { ...draft, adminNote: e.target.value } })} />
              <button type="button" onClick={async () => { if (await patch(r.id, draft)) await load(); }}>ذخیره</button>
              <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "بستن پیشنهادها" : "هم‌گروه‌های پیشنهادی"}</button>
              <button type="button" onClick={() => remove(r)}>حذف</button>
            </div>

            {open === r.id && (
              <div style={{ marginTop: 10, background: "#f5f9ff", border: "1px dashed #b7d2f2", borderRadius: 10, padding: 12 }}>
                {suggestions.length === 0 ? (
                  <span style={{ color: "#6b747d" }}>درخواست هم‌پوشانی‌دار در همین شعبه پیدا نشد.</span>
                ) : (
                  suggestions.map((s) => {
                    const common = shared(r, s);

                    return (
                      <div key={s.id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "6px 0", borderBottom: "1px solid #e1ebf7" }}>
                        <b>{s.name}</b>
                        <span style={chip}>{fa(s.partySize)} نفر</span>
                        <span style={chip}>{GROUP_TYPES[s.groupType] ?? s.groupType}</span>
                        <span style={{ fontSize: 12 }}>
                          {fa(common.length)} بازه مشترک: {common.slice(0, 3).map(slotLabel).join(" ، ")}{common.length > 3 ? " …" : ""}
                        </span>
                        <span style={{ ...chip, background: r.partySize + s.partySize >= MAX_PARTY ? "#d8f5e3" : "#fff3d6" }}>
                          جمع با این گروه: {fa(r.partySize + s.partySize)}
                        </span>
                        <button type="button" onClick={() => addToGroup(r, s)}>قرار دادن در یک گروه</button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        );
      })}
      {filtered.length === 0 && !error && <p style={{ color: "#6b747d" }}>درخواستی پیدا نشد.</p>}
    </div>
  );
}
