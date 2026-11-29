"use client";

import { useMemo, useState } from "react";

import { AGE_RANGES, BANDS, DAYS, GROUP_TYPES, MAX_PARTY, slotKey } from "@/lib/join";
import { PHONE_ERROR, parsePhone } from "@/lib/phone";

type Branch = { slug: string; name: string; area: string | null };

const fa = new Intl.NumberFormat("fa-IR");

export default function JoinClient({ branches, fixedBranch, source }: { branches: Branch[]; fixedBranch: string; source: string }) {
  const [branch, setBranch] = useState(fixedBranch || (branches.length === 1 ? branches[0].slug : ""));
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [partySize, setPartySize] = useState(0);
  const [groupType, setGroupType] = useState("");
  const [ages, setAges] = useState<string[]>([]);
  const [slots, setSlots] = useState<string[]>([]);
  const [mixedAges, setMixedAges] = useState(true);
  const [mixedGender, setMixedGender] = useState(true);
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(""); // ضدربات
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | { updated: boolean }>(null);

  const toggle = (list: string[], set: (v: string[]) => void, value: string) =>
    set(list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

  const allKeys = useMemo(() => DAYS.flatMap(([d]) => BANDS.map(([b]) => slotKey(d, b))), []);

  function setMany(keys: string[], on: boolean) {
    setSlots((cur) => (on ? [...new Set([...cur, ...keys])] : cur.filter((k) => !keys.includes(k))));
  }

  const rowKeys = (d: string) => BANDS.map(([b]) => slotKey(d, b));
  const colKeys = (b: string) => DAYS.map(([d]) => slotKey(d, b));
  const allOn = (keys: string[]) => keys.every((k) => slots.includes(k));

  async function submit() {
    setError("");

    if (!branch) return setError("شعبه را انتخاب کنید");
    if (name.trim().length < 2) return setError("نام و نام خانوادگی را وارد کنید");
    if (!parsePhone(phone)) return setError(PHONE_ERROR);
    if (partySize < 1) return setError("تعداد نفرات را انتخاب کنید");
    if (!groupType) return setError("نوع گروه را انتخاب کنید");
    if (ages.length === 0) return setError("حداقل یک رده سنی را انتخاب کنید");
    if (slots.length === 0) return setError("حداقل یک روز و ساعت را انتخاب کنید");
    if (!consent) return setError("برای ثبت، موافقت با تماس و هماهنگی لازم است");

    try {
      setBusy(true);
      const res = await fetch("/api/join-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch,
          name: name.trim(),
          phone: phone.trim(),
          partySize,
          groupType,
          ageRanges: ages,
          slots,
          acceptMixedAges: mixedAges,
          acceptMixedGender: mixedGender,
          note: note.trim(),
          source,
          website,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) return setError(data.error || "خطا در ثبت درخواست");

      setDone({ updated: !!data.updated });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      setError("ارتباط با سرور برقرار نشد. دوباره تلاش کنید");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <main className="lt-page">
        <section className="lt-hero">
          <div className="lt-beams" aria-hidden="true" />
          <h1>{done.updated ? "درخواستت به‌روز شد ✓" : "درخواستت ثبت شد ✓"}</h1>
          <p>
            به‌محض اینکه گروه مناسبی هم‌زمان با روز و ساعت‌هایی که انتخاب کردی تکمیل شود، با شماره‌ات تماس می‌گیریم تا هماهنگ کنیم.
          </p>
          <a href="/" className="lt-btn">بازگشت به سایت پادرا</a>
        </section>
      </main>
    );
  }

  return (
    <main className="lt-page">
      <section className="lt-hero">
        <div className="lt-beams" aria-hidden="true" />
        <span className="lt-tag">LASER TAG · TEAM UP</span>
        <h1>تیم ۱۰ نفره نیستید؟</h1>
        <p>
          لیزرتگ با تیم کامل جذاب‌تر است. اطلاعات‌تان را همین‌جا ثبت کنید؛ ما شما را با گروه‌های دیگر که روز و ساعت‌شان با شما می‌خورد هم‌تیم می‌کنیم و خبر می‌دهیم.
        </p>
      </section>

      <div className="lt-wrap">
        {!fixedBranch && branches.length > 1 && (
          <div className="lt-card">
            <h2><i>۱</i> شعبه</h2>
            <div className="lt-chips">
              {branches.map((b) => (
                <button type="button" key={b.slug} className={`lt-chip ${branch === b.slug ? "on" : ""}`} onClick={() => setBranch(b.slug)}>
                  {b.name}
                  {b.area ? <small>{b.area}</small> : null}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="lt-card">
          <h2><i>{fixedBranch || branches.length <= 1 ? "۱" : "۲"}</i> اطلاعات تماس</h2>
          <div className="lt-row">
            <div className="lt-field">
              <label>نام و نام خانوادگی</label>
              <input className="lt-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
            </div>
            <div className="lt-field">
              <label>شماره تماس</label>
              <input className="lt-input" dir="ltr" inputMode="tel" placeholder="09123456789" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="lt-card">
          <h2><i>{fixedBranch || branches.length <= 1 ? "۲" : "۳"}</i> گروه شما</h2>

          <div className="lt-field">
            <label>تعداد نفرات (۱ تا {fa.format(MAX_PARTY)})</label>
            <div className="lt-nums">
              {Array.from({ length: MAX_PARTY }, (_, i) => i + 1).map((n) => (
                <button type="button" key={n} className={`lt-num ${partySize === n ? "on" : ""}`} onClick={() => setPartySize(n)}>
                  {fa.format(n)}
                </button>
              ))}
            </div>
          </div>

          <div className="lt-field">
            <label>ترکیب گروه</label>
            <div className="lt-chips">
              {Object.entries(GROUP_TYPES).map(([key, label]) => (
                <button type="button" key={key} className={`lt-chip ${groupType === key ? "on" : ""}`} onClick={() => setGroupType(key)}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="lt-field">
            <label>رده سنی (می‌توانید چند مورد انتخاب کنید)</label>
            <div className="lt-chips">
              {Object.entries(AGE_RANGES).map(([key, label]) => (
                <button type="button" key={key} className={`lt-chip ${ages.includes(key) ? "on" : ""}`} onClick={() => toggle(ages, setAges, key)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lt-card">
          <h2><i>{fixedBranch || branches.length <= 1 ? "۳" : "۴"}</i> روز و ساعت‌های مناسب</h2>
          <p className="lt-muted">هر چند خانه که می‌توانید بازی کنید را تیک بزنید؛ هرچه بیشتر، شانس هم‌تیمی سریع‌تر.</p>

          <div className="lt-quick">
            <button type="button" onClick={() => setMany(allKeys, true)}>انتخاب همه</button>
            <button type="button" onClick={() => setSlots([])}>پاک کردن</button>
            <span>{fa.format(slots.length)} بازه انتخاب شده</span>
          </div>

          <div className="lt-grid-wrap">
            <table className="lt-grid">
              <thead>
                <tr>
                  <th />
                  {BANDS.map(([b, label]) => (
                    <th key={b}>
                      <button type="button" onClick={() => setMany(colKeys(b), !allOn(colKeys(b)))}>{label}</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {DAYS.map(([d, dayLabel]) => (
                  <tr key={d}>
                    <th>
                      <button type="button" onClick={() => setMany(rowKeys(d), !allOn(rowKeys(d)))}>{dayLabel}</button>
                    </th>
                    {BANDS.map(([b, label]) => {
                      const key = slotKey(d, b);
                      const on = slots.includes(key);

                      return (
                        <td key={b}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            aria-label={`${dayLabel} ${label}`}
                            className={`lt-cell ${on ? "on" : ""}`}
                            onClick={() => toggle(slots, setSlots, key)}
                          >
                            {on ? "✓" : ""}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="lt-muted">با زدن روی نام روز یا ساعت، کل ردیف یا ستون انتخاب می‌شود.</p>
        </div>

        <div className="lt-card">
          <h2><i>{fixedBranch || branches.length <= 1 ? "۴" : "۵"}</i> ترجیحات هم‌تیمی</h2>
          <label className="lt-check">
            <input type="checkbox" checked={mixedAges} onChange={(e) => setMixedAges(e.target.checked)} />
            <span>با رده‌های سنی دیگر هم مشکلی ندارم</span>
          </label>
          <label className="lt-check">
            <input type="checkbox" checked={mixedGender} onChange={(e) => setMixedGender(e.target.checked)} />
            <span>با گروه‌های مختلط (دختر و پسر) هم مشکلی ندارم</span>
          </label>
          <div className="lt-field" style={{ marginTop: 12 }}>
            <label>توضیحات (اختیاری)</label>
            <textarea className="lt-input lt-area" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثلاً: تجربه‌ی قبلی، محدودیت خاص، ترجیح ساعت دقیق…" />
          </div>
        </div>

        {/* فیلد مخفی ضدربات */}
        <input className="lt-hp" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(e) => setWebsite(e.target.value)} name="website" />

        <div className="lt-card lt-submit">
          <label className="lt-check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>موافقم که برای هماهنگی هم‌تیمی با شماره‌ام تماس گرفته شود و اطلاعات من فقط برای همین کار استفاده شود.</span>
          </label>
          {error && <div className="lt-error" role="alert">{error}</div>}
          <button type="button" className="lt-pay" onClick={submit} disabled={busy}>
            {busy ? "در حال ثبت..." : "ثبت درخواست هم‌تیمی"}
          </button>
        </div>
      </div>
    </main>
  );
}
