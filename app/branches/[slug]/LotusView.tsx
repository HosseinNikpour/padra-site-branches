"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatPrice, useBranchData } from "./useBranchData";
import type { BranchInfo, GameItem } from "./useBranchData";
import "./lotus.css";

const pad = (n: number) => String(n).padStart(2, "0");
const SHAPES = ["circle", "triangle", "square", "diamond"] as const;

function Shape({ kind }: { kind: (typeof SHAPES)[number] }) {
  return <i className={`sq-shape sq-${kind}`} aria-hidden="true" />;
}

/** اسلاید‌شوی بازی‌ها: عکس بزرگ، زیرش توضیحات و یک‌جا مدت و نفرات و قیمت */
function Slideshow({ games }: { games: GameItem[] }) {
  const n = games.length;
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const startX = useRef<number | null>(null);

  const go = useCallback((i: number) => setIdx(((i % n) + n) % n), [n]);
  const game = games[idx];

  // با پنهان شدن تب، اسلاید و نوار پیشرفت متوقف می‌شود
  useEffect(() => {
    const onVisibility = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    // جهت صفحه راست‌به‌چپ است: چپ = بعدی، راست = قبلی
    if (e.key === "ArrowLeft") go(idx + 1);
    if (e.key === "ArrowRight") go(idx - 1);
  }

  function onPointerUp(e: React.PointerEvent) {
    if (startX.current === null) return;
    const dx = e.clientX - startX.current;
    startX.current = null;
    if (Math.abs(dx) > 50) go(dx < 0 ? idx + 1 : idx - 1);
  }

  return (
    <div
      className="sq-slider"
      role="region"
      aria-roledescription="carousel"
      aria-label="بازی‌های لوتوس"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        className="sq-stage"
        onPointerDown={(e) => (startX.current = e.clientX)}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (startX.current = null)}
      >
        {games.map((g, i) => (
          <figure key={g.id} className={`sq-slide ${i === idx ? "on" : ""}`} aria-hidden={i !== idx}>
            {g.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={g.image} alt={g.name} draggable={false} loading={i === 0 ? "eager" : "lazy"} />
            ) : (
              <div className="sq-ph" aria-hidden="true">
                <Shape kind={SHAPES[i % 4]} />
              </div>
            )}
            <div className="sq-vignette" />
            <span className="sq-bignum" aria-hidden="true">{pad(i + 1)}</span>
          </figure>
        ))}

        <div className="sq-counter" aria-live="polite">
          {pad(idx + 1)} <span>/ {pad(n)}</span>
        </div>

        {n > 1 && (
          <>
            <button type="button" className="sq-nav sq-nav-prev" onClick={() => go(idx - 1)} aria-label="بازی قبلی">→</button>
            <button type="button" className="sq-nav sq-nav-next" onClick={() => go(idx + 1)} aria-label="بازی بعدی">←</button>
            <div className={`sq-progress ${paused ? "paused" : ""}`} aria-hidden="true">
              <i key={idx} onAnimationEnd={() => go(idx + 1)} />
            </div>
          </>
        )}
      </div>

      <div className="sq-panel" key={game.id}>
        <div className="sq-panel-text">
          <small className="sq-round">ROUND {pad(idx + 1)}</small>
          <h3>{game.name}</h3>
          {game.description && <p>{game.description}</p>}
        </div>

        <div className="sq-panel-side">
          <div className="sq-stats">
            <div><small>مدت زمان</small><b>{game.duration || "—"}</b></div>
            <div><small>تعداد نفرات</small><b>{game.capacity || "—"}</b></div>
            <div><small>قیمت</small><b>{formatPrice(game.price)}</b></div>
          </div>
          <Link href={`/booking?gameId=${game.id}`} className="sq-btn sq-btn-wide">رزرو این بازی</Link>
        </div>
      </div>

      {n > 1 && (
        <div className="sq-thumbs" role="tablist" aria-label="انتخاب بازی">
          {games.map((g, i) => (
            <button type="button" key={g.id} role="tab" aria-selected={i === idx} className={`sq-thumb ${i === idx ? "on" : ""}`} onClick={() => go(i)}>
              <span className="sq-thumb-img">
                {g.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={g.image} alt="" draggable={false} loading="lazy" />
                ) : (
                  <Shape kind={SHAPES[i % 4]} />
                )}
              </span>
              <span className="sq-thumb-name"><em>{pad(i + 1)}</em> {g.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** شعبه لوتوس: فقط اسلایدشوی بازی‌ها — تم «اسکویید»: قرمز، سفید و مشکی */
export default function LotusView({ branch }: { branch: BranchInfo }) {
  const { games, loadingGames } = useBranchData(branch.slug);

  return (
    <div className="sq-page sq-only" dir="rtl">
      <section className="sq-arena" id="games">
        {loadingGames ? (
          <div className="sq-skeleton" />
        ) : games.length === 0 ? (
          <div className="sq-empty">بازی‌های این شعبه به‌زودی اضافه می‌شوند.</div>
        ) : (
          <Slideshow games={games} />
        )}
      </section>
    </div>
  );
}
