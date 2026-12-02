export class BookingError extends Error {
  status: number;
  /** کد ماشینی خطا؛ مثلاً OVER_CAPACITY برای تأیید رزرو بیش از ظرفیت توسط پرسنل */
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
