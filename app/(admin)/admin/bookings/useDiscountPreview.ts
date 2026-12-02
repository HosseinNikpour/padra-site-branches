"use client";

import { useEffect, useState } from "react";

/** پیش‌نمایش تخفیف برای فرم‌های ثبت حضوری؛ مبلغ نهایی هنگام ثبت در سرور دوباره حساب می‌شود. */
export function useDiscountPreview(p: { code: string; kind: string; amount: number; targetId?: number; branch?: string }) {
  const [state, setState] = useState<{ final: number; discount: number } | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const code = p.code.trim();

    if (!code || p.amount <= 0) {
      setState(null);
      setMessage("");
      return;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/discounts/validate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code, kind: p.kind, amount: p.amount, targetId: p.targetId, branch: p.branch }),
        });
        const d = await res.json().catch(() => ({}));

        if (!active) return;

        if (!res.ok) {
          setState(null);
          setMessage(d.error || "کد تخفیف معتبر نیست");
        } else {
          setState({ final: d.final, discount: d.discount });
          setMessage(`تخفیف ${Number(d.discount).toLocaleString("fa-IR")} تومان اعمال شد`);
        }
      } catch {
        if (active) {
          setState(null);
          setMessage("ارتباط با سرور برقرار نشد");
        }
      }
    }, 500);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [p.code, p.kind, p.amount, p.targetId, p.branch]);

  return { final: state ? state.final : null, discount: state?.discount ?? 0, message };
}
