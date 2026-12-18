"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { CrudCard, CrudField, CrudPage } from "@/components/admin/crud/CrudPage";
import { useFeedback } from "@/components/ui/Feedback";
import JalaliDateSelect from "@/components/staff/JalaliDateSelect";
import { businessNow } from "@/lib/availability";
import {
  GAME_ROUNDS,
  compareCover,
  isAlive,
  parseRounds,
  serializeRounds,
  standing,
  type RoundResult,
} from "@/lib/game-rounds";

import "../bookings-views.css";
import "./rounds.css";

type SessionItem = {
  type: "game" | "event";
  id: number;
  title: string;
  startTime: string;
  endTime: string;
  bookings: number;
  people: number;
  registered: number;
};

type Player = {
  id: number;
  fullName: string;
  coverNumber: string;
  note: string;
  customerName: string;
  rounds: RoundResult[];
};

const fa = (n: number) => n.toLocaleString("fa-IR");
const sessionKey = (s: Pick<SessionItem, "type" | "id" | "startTime">) => `${s.type}:${s.id}:${s.startTime}`;
const NEXT: Record<RoundResult, RoundResult> = { "-": "W", W: "L", L: "R", R: "-" };
const LABEL: Record<RoundResult, string> = { W: "برد", L: "باخت", R: "مجدد", "-": "—" };

/** صفحه‌ی نتایج مراحل بازی: انتخاب تاریخ و سانس، فهرست بازیکنان به ترتیب شماره کاور و ثبت برد/باخت هر مرحله */
export default function RoundsPage() {
  const { toast } = useFeedback();

  const [date, setDate] = useState(() => businessNow().date);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [selected, setSelected] = useState("");
  const [players, setPlayers] = useState<Player[]>([]);
  const [saved, setSaved] = useState<Record<number, string>>({});
  const [totalBooked, setTotalBooked] = useState(0);
  const [round, setRound] = useState(0);
  const [onlyAlive, setOnlyAlive] = useState(false);

  const [loadingSessions, setLoadingSessions] = useState(false);
  const [loadingPlayers, setLoadingPlayers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const current = sessions.find((s) => sessionKey(s) === selected) ?? null;

  const changed = useMemo(
    () => players.filter((p) => serializeRounds(p.rounds) !== (saved[p.id] ?? "-----")),
    [players, saved]
  );
  const dirty = changed.length > 0;

  function confirmLeave() {
    return !dirty || window.confirm("نتایج ذخیره‌نشده از بین می‌رود. ادامه می‌دهید؟");
  }

  // ── سانس‌های روز ──────────────────────────────────────
  const loadSessions = useCallback(async (day: string) => {
    try {
      setLoadingSessions(true);
      setError("");

      const res = await fetch(`/api/session-rounds?date=${day}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "خطا در دریافت سانس‌ها");

      const list: SessionItem[] = data.sessions ?? [];
      setSessions(list);
      setPlayers([]);
      setSaved({});
      setSelected(list.length === 1 ? sessionKey(list[0]) : "");
    } catch (err) {
      setSessions([]);
      setSelected("");
      setError(err instanceof Error ? err.message : "خطا در دریافت سانس‌ها");
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    loadSessions(date);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadSessions]);

  // ── بازیکنان سانس ─────────────────────────────────────
  const loadPlayers = useCallback(async (day: string, s: SessionItem) => {
    try {
      setLoadingPlayers(true);
      setError("");

      const qs = new URLSearchParams({ date: day, type: s.type, id: String(s.id), startTime: s.startTime });
      const res = await fetch(`/api/session-rounds?${qs}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "خطا در دریافت بازیکنان");

      const list: Player[] = (data.players as (Omit<Player, "rounds"> & { rounds: string })[]).map((p) => ({
        id: p.id,
        fullName: p.fullName,
        coverNumber: p.coverNumber,
        note: p.note,
        customerName: p.customerName,
        rounds: parseRounds(p.rounds),
      }));

      setPlayers(list);
      setSaved(Object.fromEntries(list.map((p) => [p.id, serializeRounds(p.rounds)])));
      setTotalBooked(data.totalBooked ?? 0);
      setRound(0);
    } catch (err) {
      setPlayers([]);
      setError(err instanceof Error ? err.message : "خطا در دریافت بازیکنان");
    } finally {
      setLoadingPlayers(false);
    }
  }, []);

  useEffect(() => {
    if (current) loadPlayers(date, current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const sorted = useMemo(() => [...players].sort(compareCover), [players]);

  const roundStats = useMemo(
    () =>
      Array.from({ length: GAME_ROUNDS }, (_, r) => {
        const alive = players.filter((p) => isAlive(p.rounds, r));
        return {
          alive: alive.length,
          won: alive.filter((p) => p.rounds[r] === "W").length,
          lost: alive.filter((p) => p.rounds[r] === "L").length,
          revived: alive.filter((p) => p.rounds[r] === "R").length,
          pending: alive.filter((p) => p.rounds[r] === "-").length,
        };
      }),
    [players]
  );

  const shown = onlyAlive ? sorted.filter((p) => isAlive(p.rounds, round)) : sorted;
  const champions = players.filter((p) => standing(p.rounds).kind === "champion").length;

  // ── ویرایش نتایج ─────────────────────────────────────
  function setCell(id: number, r: number, value: RoundResult) {
    setPlayers((list) =>
      list.map((p) => {
        if (p.id !== id) return p;
        const rounds = [...p.rounds];
        rounds[r] = value;
        return { ...p, rounds: parseRounds(rounds.join("")) }; // بعد از باخت، مرحله‌های بعدی خودکار پاک می‌شود
      })
    );
  }

  /** شانس مجدد: بازیکنی که در مرحله‌ی r باخته دوباره وارد بازی می‌شود (باخت ← «مجدد») */
  function revive(id: number) {
    setPlayers((list) =>
      list.map((p) => {
        if (p.id !== id) return p;
        const lost = p.rounds.indexOf("L");
        if (lost < 0) return p;
        const rounds = [...p.rounds];
        rounds[lost] = "R";
        return { ...p, rounds };
      })
    );
  }

  /** همه‌ی بازیکنانِ هنوز در بازیِ این مرحله که نتیجه‌شان نامشخص است */
  function fillPending(value: "W" | "L") {
    setPlayers((list) =>
      list.map((p) => {
        if (!isAlive(p.rounds, round) || p.rounds[round] !== "-") return p;
        const rounds = [...p.rounds];
        rounds[round] = value;
        return { ...p, rounds: parseRounds(rounds.join("")) };
      })
    );
  }

  function clearRound() {
    setPlayers((list) =>
      list.map((p) => {
        if (!isAlive(p.rounds, round)) return p;
        const rounds = [...p.rounds];
        for (let i = round; i < GAME_ROUNDS; i++) rounds[i] = "-";
        return { ...p, rounds };
      })
    );
  }

  async function save() {
    try {
      setSaving(true);
      setError("");

      const res = await fetch("/api/session-rounds", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ results: changed.map((p) => ({ id: p.id, rounds: serializeRounds(p.rounds) })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "خطا در ذخیره نتایج");

      setSaved(Object.fromEntries(players.map((p) => [p.id, serializeRounds(p.rounds)])));
      toast(`نتیجه‌ی ${fa(data.count)} بازیکن ذخیره شد`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "خطا در ذخیره نتایج");
    } finally {
      setSaving(false);
    }
  }

  const stat = roundStats[round];

  return (
    <CrudPage
      eyebrow="PADRA BOOKINGS"
      title="نتایج مراحل بازی"
      description="تاریخ و سانس را انتخاب کنید؛ بازیکنان به ترتیب شماره کاور نمایش داده می‌شوند. روی هر مرحله بزنید تا برد، باخت یا نامشخص شود."
      headerAction={
        <Link href="/admin/bookings" className="crud-button crud-button--secondary">
          بازگشت به رزروها
        </Link>
      }
    >
      <CrudCard title="انتخاب تاریخ و سانس">
        <div className="rd-pick">
          <CrudField label="تاریخ (شمسی)">
            <JalaliDateSelect
              value={date}
              onChange={(next) => {
                if (!confirmLeave()) return;
                setDate(next);
                loadSessions(next);
              }}
              yearsBefore={1}
              yearsAfter={1}
            />
          </CrudField>

          <CrudField label="میان‌بر">
            <button
              type="button"
              className="crud-button crud-button--secondary"
              onClick={() => {
                if (!confirmLeave()) return;
                const today = businessNow().date;
                setDate(today);
                loadSessions(today);
              }}
            >
              امروز
            </button>
          </CrudField>
        </div>

        {loadingSessions && <p>در حال دریافت سانس‌ها...</p>}

        {!loadingSessions && sessions.length === 0 && !error && (
          <p className="rd-hint">برای این تاریخ رزرو قطعی بازی یا ایونت ثبت نشده است.</p>
        )}

        {sessions.length > 0 && (
          <div className="rd-sessions" role="listbox" aria-label="سانس‌ها">
            {sessions.map((s) => (
              <button
                key={sessionKey(s)}
                type="button"
                role="option"
                aria-selected={selected === sessionKey(s)}
                className={`rd-session ${selected === sessionKey(s) ? "on" : ""}`}
                onClick={() => {
                  if (selected !== sessionKey(s) && !confirmLeave()) return;
                  setSelected(sessionKey(s));
                }}
              >
                <b>{s.title}</b>
                <span dir="ltr">{s.startTime} – {s.endTime}</span>
                <small>{fa(s.registered)} نفر ثبت‌شده از {fa(s.people)}</small>
              </button>
            ))}
          </div>
        )}
      </CrudCard>

      {error && <div className="crud-alert crud-alert--error" role="alert">{error}</div>}

      {current && (
        <CrudCard title={`${current.title} — ${current.startTime} تا ${current.endTime}`}>
          {loadingPlayers && <p>در حال دریافت بازیکنان...</p>}

          {!loadingPlayers && players.length === 0 && (
            <p className="rd-hint">
              هنوز نفری برای این سانس ثبت نشده. ابتدا از دکمه‌ی «نفرات» کنار هر رزرو، اطلاعات نفرات (نام و شماره کاور) را وارد کنید.
              {totalBooked > 0 && ` (${fa(totalBooked)} نفر رزرو شده)`}
            </p>
          )}

          {players.length > 0 && (
            <>
              <div className="rd-tabs" role="tablist" aria-label="مرحله">
                {roundStats.map((st, r) => (
                  <button
                    key={r}
                    type="button"
                    role="tab"
                    aria-selected={round === r}
                    className={`rd-tab ${round === r ? "on" : ""}`}
                    onClick={() => setRound(r)}
                  >
                    مرحله {fa(r + 1)}
                    <small>{fa(st.alive)} نفر</small>
                  </button>
                ))}
              </div>

              <div className="rd-panel">
                <div className="rd-counts">
                  <span className="w">برنده <b>{fa(stat.won)}</b></span>
                  <span className="l">بازنده <b>{fa(stat.lost)}</b></span>
                  <span className="r">شانس مجدد <b>{fa(stat.revived)}</b></span>
                  <span>بدون نتیجه <b>{fa(stat.pending)}</b></span>
                  {round === GAME_ROUNDS - 1 && <span className="c">قهرمان <b>{fa(champions)}</b></span>}
                </div>

                <div className="rd-bulk">
                  <button type="button" className="crud-button crud-button--secondary" disabled={!stat.pending} onClick={() => fillPending("W")}>
                    بقیه را برنده کن
                  </button>
                  <button type="button" className="crud-button crud-button--secondary" disabled={!stat.pending} onClick={() => fillPending("L")}>
                    بقیه را بازنده کن
                  </button>
                  <button type="button" className="crud-button crud-button--secondary" onClick={clearRound}>
                    پاک کردن این مرحله
                  </button>
                </div>

                <label className="rd-check">
                  <input type="checkbox" checked={onlyAlive} onChange={(e) => setOnlyAlive(e.target.checked)} />
                  فقط بازیکنان باقی‌مانده در مرحله {fa(round + 1)}
                </label>
              </div>

              <p className="rd-legend" aria-hidden="true">
                <span className="w">برد</span>
                <span className="l">باخت (حذف)</span>
                <span className="r">مجدد = باخت با شانس مجدد، در بازی می‌ماند</span>
              </p>

              <ol className="rd-list">
                {shown.map((p, index) => {
                  const st = standing(p.rounds);

                  return (
                    <li key={p.id} className={`rd-row rd-row--${st.kind} ${st.revives > 0 ? "rd-row--revived" : ""}`}>
                      <span className="rd-cover" title="شماره کاور">{p.coverNumber || "—"}</span>

                      <div className="rd-name">
                        <b>{p.fullName}</b>
                        {p.note && <small>{p.note}</small>}
                        <em>
                          {st.kind === "champion" && "برنده‌ی نهایی"}
                          {st.kind === "eliminated" && `حذف در مرحله ${fa(st.round)}`}
                          {st.kind === "playing" && `در بازی (مرحله ${fa(st.round)})`}
                          {st.revives > 0 && ` · شانس مجدد ${fa(st.revives)}`}
                        </em>
                        {st.kind === "eliminated" && (
                          <button type="button" className="rd-revive" onClick={() => revive(p.id)}>
                            شانس مجدد — برگرداندن به بازی
                          </button>
                        )}
                      </div>

                      <div className="rd-cells">
                        {p.rounds.map((value, r) => {
                          const alive = isAlive(p.rounds, r);

                          return (
                            <button
                              key={r}
                              type="button"
                              disabled={!alive}
                              className={`rd-cell rd-cell--${alive ? value : "off"} ${round === r ? "cur" : ""}`}
                              aria-label={`${p.fullName} مرحله ${r + 1}: ${alive ? LABEL[value] : "حذف شده"}`}
                              onClick={() => setCell(p.id, r, NEXT[value])}
                            >
                              <i>{fa(r + 1)}</i>
                              <b>{alive ? LABEL[value] : "حذف"}</b>
                            </button>
                          );
                        })}
                      </div>

                      <span className="rd-index" aria-hidden="true">{fa(index + 1)}</span>
                    </li>
                  );
                })}

                {shown.length === 0 && <li className="rd-hint">بازیکنی برای نمایش نیست.</li>}
              </ol>

              <div className="rd-save">
                <button type="button" className="crud-button" disabled={saving || changed.length === 0} onClick={save}>
                  {saving ? "در حال ذخیره..." : changed.length ? `ذخیره‌ی نتایج (${fa(changed.length)} تغییر)` : "همه‌ی نتایج ذخیره شده"}
                </button>
                {changed.length > 0 && <span className="rd-unsaved">تغییرات ذخیره‌نشده دارید</span>}
              </div>
            </>
          )}
        </CrudCard>
      )}
    </CrudPage>
  );
}
