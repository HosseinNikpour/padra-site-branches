/** نوع پرداخت رزرو (مشترک بین سرور و کلاینت) */
export const PAYMENT_METHODS = ["GATEWAY", "CARD_TO_CARD", "POS", "CASH"] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  GATEWAY: "درگاه",
  CARD_TO_CARD: "کارت به کارت",
  POS: "کارتخوان",
  CASH: "نقدی",
};

/** مقدار نامعتبر یا خالی → null */
export function parsePaymentMethod(value: unknown): PaymentMethod | null {
  return PAYMENT_METHODS.includes(value as PaymentMethod) ? (value as PaymentMethod) : null;
}

export function paymentMethodLabel(value: string | null | undefined): string {
  return value && value in PAYMENT_METHOD_LABEL ? PAYMENT_METHOD_LABEL[value as PaymentMethod] : "—";
}
