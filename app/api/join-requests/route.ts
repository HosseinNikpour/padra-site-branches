import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { ACTIVITY, AGE_RANGES, ALL_SLOTS, GROUP_TYPES, MAX_PARTY } from "@/lib/join";
import { PHONE_ERROR, parsePhone } from "@/lib/phone";
import { prisma } from "@/lib/prisma";
import { getClientIp, rateLimit } from "@/lib/rate-limit";

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** ثبت درخواست همگروهی (عمومی؛ از لینک اینستاگرام) */
export async function POST(request: Request) {
  try {
    const ipLimit = await rateLimit(`join:ip:${getClientIp(request)}`, 10, 60 * 60 * 1000);
    if (!ipLimit.allowed) return bad("تعداد درخواست‌ها زیاد است. کمی بعد دوباره امتحان کنید", 429);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return bad("اطلاعات نامعتبر است");

    // فیلد مخفی ضدربات؛ آدم‌ها آن را پر نمی‌کنند
    if (String(body.website ?? "").trim()) return NextResponse.json({ ok: true }, { status: 201 });

    const branch = await prisma.branch.findFirst({ where: { slug: String(body.branch ?? ""), isActive: true } });
    if (!branch) return bad("شعبه را انتخاب کنید");

    const name = String(body.name ?? "").trim();
    if (name.length < 2 || name.length > 60) return bad("نام و نام خانوادگی را وارد کنید");

    const phone = parsePhone(body.phone);
    if (!phone) return bad(PHONE_ERROR);

    const phoneLimit = await rateLimit(`join:phone:${phone}`, 5, 24 * 60 * 60 * 1000);
    if (!phoneLimit.allowed) return bad("برای این شماره چند درخواست ثبت شده است. بعداً تلاش کنید", 429);

    const partySize = Number(body.partySize);
    if (!Number.isInteger(partySize) || partySize < 1 || partySize > MAX_PARTY) return bad(`تعداد نفرات باید بین ۱ تا ${MAX_PARTY} باشد`);

    const groupType = String(body.groupType ?? "");
    if (!(groupType in GROUP_TYPES)) return bad("نوع گروه را انتخاب کنید");

    const ageRanges: string[] = [...new Set<string>(Array.isArray(body.ageRanges) ? body.ageRanges.map((value: unknown) => String(value)) : [])].filter((value) => value in AGE_RANGES);
    if (ageRanges.length === 0) return bad("حداقل یک رده سنی را انتخاب کنید");

    const slots: string[] = [...new Set<string>(Array.isArray(body.slots) ? body.slots.map((value: unknown) => String(value)) : [])].filter((value) => ALL_SLOTS.includes(value));
    if (slots.length === 0) return bad("حداقل یک روز و ساعت را انتخاب کنید");

    const note = String(body.note ?? "").trim().slice(0, 300) || null;
    const source = String(body.source ?? "").trim().slice(0, 40) || null;

    const data = {
      branchId: branch.id,
      name,
      phone,
      partySize,
      groupType,
      ageRanges,
      slots,
      acceptMixedAges: body.acceptMixedAges !== false,
      acceptMixedGender: body.acceptMixedGender !== false,
      note,
    };

    // درخواست باز قبلی همین شماره در همین شعبه، به‌جای تکرار، به‌روز می‌شود
    const existing = await prisma.joinRequest.findFirst({
      where: { phone, branchId: branch.id, activity: ACTIVITY, status: { in: ["NEW", "CONTACTED"] } },
      orderBy: { id: "desc" },
    });

    if (existing) {
      await prisma.joinRequest.update({ where: { id: existing.id }, data });
      return NextResponse.json({ ok: true, updated: true });
    }

    await prisma.joinRequest.create({ data: { ...data, activity: ACTIVITY, source } });
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("JOIN REQUEST POST ERROR:", error);
    return bad("خطا در ثبت درخواست. دوباره تلاش کنید", 500);
  }
}

export async function GET() {
  try {
    const auth = await authorize("bookings.view");
    if (!auth.ok) return auth.response;

    const list = await prisma.joinRequest.findMany({
      include: { branch: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 1000,
    });

    return NextResponse.json(list);
  } catch (error) {
    console.error("JOIN REQUEST GET ERROR:", error);
    return NextResponse.json({ error: "دیتابیس برای درخواست‌ها آماده نیست (مایگریشن اجرا نشده)" }, { status: 500 });
  }
}
