import { getT } from "@/lib/lang";
import { Send } from "@/components/flows/Send";
import { getSettings } from "@/lib/settings";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Send") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  return <Send initialCode={sp.code ?? ""} destinations={s.destinations} platforms={s.platforms} dispatchTypes={s.dispatchTypes ?? []} />;
}
