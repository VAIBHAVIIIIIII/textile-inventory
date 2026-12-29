import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { requireUser, isOwner } from "@/lib/auth";
import { TakeOut } from "@/components/flows/TakeOut";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Take out") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const s = await getSettings();
  return <TakeOut initialCode={sp.code ?? ""} settings={{ destinations: s.destinations, platforms: s.platforms }} owner={isOwner(user)} />;
}
