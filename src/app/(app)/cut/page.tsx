import { getT } from "@/lib/lang";
import { Cut } from "@/components/flows/Cut";
import { getSettings } from "@/lib/settings";
import { requireUser, isOwner } from "@/lib/auth";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Cut") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const s = await getSettings();
  return <Cut initialCode={sp.code ?? ""} destinations={s.destinations.map((d) => ({ key: d.key, label: d.label }))} owner={isOwner(user)} />;
}
