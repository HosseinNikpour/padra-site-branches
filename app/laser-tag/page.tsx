import type { Metadata } from "next";
import SiteHeader from "@/components/site/SiteHeader";
import SiteFooter from "@/components/site/SiteFooter";
import JoinClient from "./JoinClient";
import { prisma } from "@/lib/prisma";
import "../site.css";
import "./laser.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "هم‌تیمی لیزرتگ | پادرا پارک",
  description: "تیم ۱۰ نفره نیستید؟ درخواست بدهید تا شما را با گروه‌های دیگر هم‌تیم کنیم.",
};

type Props = { searchParams: Promise<{ branch?: string; src?: string }> };

export default async function LaserTagPage({ searchParams }: Props) {
  const { branch, src } = await searchParams;
  const branches = await prisma.branch.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
    select: { slug: true, name: true, area: true },
  });

  const fixed = branches.find((b) => b.slug === branch)?.slug ?? "";

  return (
    <>
      <SiteHeader />
      <JoinClient branches={branches} fixedBranch={fixed} source={src ?? ""} />
      <SiteFooter />
    </>
  );
}
