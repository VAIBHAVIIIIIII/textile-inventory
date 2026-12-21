import { getT } from "@/lib/lang";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { istDay } from "@/lib/dates";
import { InwardForm } from "@/components/flows/InwardForm";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("New rolls") };
}

export default async function Page() {
  await requireUser();
  const [merchants, s] = await Promise.all([prisma.merchant.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }), getSettings()]);
  return <InwardForm merchants={merchants} categories={s.categories} trimCm={s.trimCm} trimSuiting={s.trimSuiting} today={istDay()} />;
}
