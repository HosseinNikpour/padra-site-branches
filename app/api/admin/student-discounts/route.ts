import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { authorize } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const clean = (v: unknown) => typeof v === "string" ? v.trim() : "";

export async function GET(request: Request) {
  const auth = await authorize("bookings.view");
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim();
  const students = await prisma.studentDiscount.findMany({
    where: q ? { OR: [
      { fullName: { contains: q, mode: "insensitive" } },
      { studentNumber: { contains: q } },
      { phone: { contains: q } },
      { university: { contains: q, mode: "insensitive" } },
    ] } : undefined,
    include: { redemptions: { orderBy: [{ usedDate: "desc" }, { createdAt: "desc" }] } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return NextResponse.json(students);
}

export async function POST(request: Request) {
  const auth = await authorize("bookings.view");
  if (!auth.ok) return auth.response;
  try {
    const body = await request.json();
    const fullName = clean(body.fullName);
    const studentNumber = clean(body.studentNumber);
    const phone = clean(body.phone).replace(/[\s-]/g, "");
    const university = clean(body.university);
    const note = clean(body.note);
    if (!fullName || !studentNumber || !phone || !university) {
      return NextResponse.json({ error: "نام، شماره دانشجویی، شماره تماس و دانشگاه الزامی است." }, { status: 400 });
    }
    if (!/^09\d{9}$/.test(phone)) return NextResponse.json({ error: "شماره تماس معتبر نیست." }, { status: 400 });
    const student = await prisma.studentDiscount.create({ data: {
      fullName, studentNumber, phone, university, note: note || null,
      registeredById: auth.user.id, registeredByName: auth.user.name,
      totalCredits: 5, discountAmount: 200000,
    }, include: { redemptions: true } });
    return NextResponse.json(student, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "این شماره دانشجویی قبلاً ثبت شده است." }, { status: 409 });
    }
    console.error("STUDENT DISCOUNT CREATE ERROR", error);
    return NextResponse.json({ error: "ثبت اطلاعات دانشجو انجام نشد." }, { status: 500 });
  }
}
