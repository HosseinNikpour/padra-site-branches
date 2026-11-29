import { NextResponse } from "next/server";

import { authorize } from "@/lib/auth";
import { STATUS } from "@/lib/join";
import { prisma } from "@/lib/prisma";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const auth = await authorize("bookings.manage");
    if (!auth.ok) return auth.response;

    const id = Number((await params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "شناسه معتبر نیست" }, { status: 400 });

    const body = await request.json();
    const data: { status?: string; groupLabel?: string | null; adminNote?: string | null } = {};

    if (body.status !== undefined) {
      if (!(String(body.status) in STATUS)) return NextResponse.json({ error: "وضعیت معتبر نیست" }, { status: 400 });
      data.status = String(body.status);
    }
    if (body.groupLabel !== undefined) data.groupLabel = String(body.groupLabel).trim().slice(0, 60) || null;
    if (body.adminNote !== undefined) data.adminNote = String(body.adminNote).trim().slice(0, 500) || null;

    return NextResponse.json(await prisma.joinRequest.update({ where: { id }, data }));
  } catch (error) {
    console.error("JOIN REQUEST PATCH ERROR:", error);
    return NextResponse.json({ error: "خطا در ذخیره" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const auth = await authorize("bookings.manage");
    if (!auth.ok) return auth.response;

    const id = Number((await params).id);
    if (!Number.isInteger(id)) return NextResponse.json({ error: "شناسه معتبر نیست" }, { status: 400 });

    await prisma.joinRequest.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("JOIN REQUEST DELETE ERROR:", error);
    return NextResponse.json({ error: "خطا در حذف" }, { status: 500 });
  }
}
