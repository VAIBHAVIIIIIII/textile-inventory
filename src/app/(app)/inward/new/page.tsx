import { getT } from "@/lib/lang";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { istDay } from "@/lib/dates";
import { nextRollNo } from "@/lib/services/tracking";
import { InwardForm } from "@/components/flows/InwardForm";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("New rolls") };
}
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireUser();
  const [merchants, s, next] = await Promise.all([prisma.merchant.findMany({ orderBy: { name: "asc" }, select: { name: true } }), getSettings(), nextRollNo()]);
  return <InwardForm merchants={merchants.map((m) => m.name)} categories={s.categories} nextRollNo={next} today={istDay()} />;
}
