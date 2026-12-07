import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { authorize } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function tehranDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await authorize("bookings.view");
  if (!auth.ok) return auth.response;
  const { id: rawId } = await context.params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) return NextResponse.json({ error: "شناسه نامعتبر است." }, { status: 400 });

  const today = tehranDateKey();
  const usedDate = new Date(`${today}T00:00:00.000Z`);
  try {
    const result = await prisma.$transaction(async (tx) => {
      const student = await tx.studentDiscount.findUnique({ where: { id }, include: { redemptions: true } });
      if (!student) throw new Error("STUDENT_NOT_FOUND");
      // آخرین روز کمپین ۳۰ آذر ۱۴۰۵ است؛ تاریخ امروز بر اساس ساعت تهران محاسبه شده است.
      if (today > "2026-12-21") throw new Error("CAMPAIGN_EXPIRED");
      const used = student.redemptions.length;
      if (used >= student.totalCredits) throw new Error("NO_CREDITS");
      return tx.studentDiscountRedemption.create({ data: {
        studentId: id, usedDate, amount: student.discountAmount,
        redeemedById: auth.user.id, redeemedByName: auth.user.name,
      } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, redemption: result });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "STUDENT_NOT_FOUND") return NextResponse.json({ error: "دانشجو پیدا نشد." }, { status: 404 });
      if (error.message === "CAMPAIGN_EXPIRED") return NextResponse.json({ error: "مهلت استفاده از تخفیف به پایان رسیده است." }, { status: 400 });
      if (error.message === "NO_CREDITS") return NextResponse.json({ error: "اعتبار تخفیف این دانشجو تمام شده است." }, { status: 400 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034")) {
      return NextResponse.json({ error: "این دانشجو امروز یک بار از تخفیف استفاده کرده است." }, { status: 409 });
    }
    console.error("STUDENT DISCOUNT REDEEM ERROR", error);
    return NextResponse.json({ error: "ثبت استفاده از تخفیف انجام نشد." }, { status: 500 });
  }
}
