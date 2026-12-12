"use client";

import { CrudField } from "@/components/admin/crud/CrudPage";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/lib/payment-method";

import "./bookings-views.css";

const fa = (n: number) => n.toLocaleString("fa-IR");

/**
 * مبلغ هر نفر (از زمان‌بندی)، مبلغ کل (محاسباتی)، مبلغ پرداخت‌شده (پیش‌فرض = مبلغ کل) و باقی‌مانده (محاسباتی).
 * paidInput = null یعنی «کل مبلغ پرداخت شده» و با تغییر مبلغ کل خودکار هماهنگ می‌ماند.
 * unitPrice: undefined = این نوع رزرو قیمت هر نفر ندارد (تولد/اردو)؛ null = هنوز نوبتی انتخاب نشده.
 */
export default function PaymentFields({
  total,
  paidInput,
  onPaidChange,
  message,
  unitPrice,
  quantity,
  method,
  onMethodChange,
}: {
  total: number;
  paidInput: string | null;
  onPaidChange: (value: string) => void;
  message?: string;
  unitPrice?: number | null;
  quantity?: number;
  /** نوع پرداخت (GATEWAY | CARD_TO_CARD | POS | CASH)؛ خالی = انتخاب نشده */
  method?: string;
  onMethodChange?: (value: string) => void;
}) {
  const paid = paidInput === null ? total : Number(paidInput) || 0;
  const remaining = Math.max(total - paid, 0);
  const over = paid > total;

  return (
    <>
      <div className="crud-form-grid bf-3">
        {unitPrice !== undefined && (
          <CrudField label="مبلغ هر نفر (از زمان‌بندی)">
            <input value={unitPrice === null ? "—" : `${fa(unitPrice)} تومان`} readOnly tabIndex={-1} />
          </CrudField>
        )}

        <CrudField label={unitPrice !== undefined && quantity ? `مبلغ کل (${fa(quantity)} نفر × مبلغ نوبت)` : "مبلغ کل (محاسبه‌شده)"}>
          <input value={`${fa(total)} تومان`} readOnly tabIndex={-1} style={{ fontWeight: 700 }} />
        </CrudField>

        <CrudField label="مبلغ پرداخت‌شده (تومان)">
          <input type="number" min={0} max={total} value={paidInput ?? String(total)} onChange={(e) => onPaidChange(e.target.value)} dir="ltr" />
        </CrudField>

        <CrudField label="باقی‌مانده">
          <input
            readOnly
            tabIndex={-1}
            value={remaining > 0 ? `${fa(remaining)} تومان` : "تسویه شده"}
            style={{ color: remaining > 0 ? "#b42318" : "#0c8a50", fontWeight: 700 }}
          />
        </CrudField>

        {onMethodChange && (
          <CrudField label="نوع پرداخت">
            <select value={method ?? ""} onChange={(e) => onMethodChange(e.target.value)}>
              <option value="">انتخاب کنید</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{PAYMENT_METHOD_LABEL[m]}</option>
              ))}
            </select>
          </CrudField>
        )}
      </div>

      {unitPrice === 0 && (
        <small className="bf-hint bf-warn">برای این نوبت در «زمان‌بندی» قیمتی ثبت نشده (۰ تومان)؛ قیمت هر نفر را در صفحه زمان‌بندی تعریف کنید.</small>
      )}
      {message && <small className="bf-hint" style={{ color: "#0c6b47" }}>{message}</small>}
      {over && <small className="bf-hint bf-warn">مبلغ پرداخت‌شده بیشتر از مبلغ کل است.</small>}
    </>
  );
}
