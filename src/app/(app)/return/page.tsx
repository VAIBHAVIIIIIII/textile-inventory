import { getT } from "@/lib/lang";
import { ReturnFlow } from "@/components/flows/ReturnFlow";
import { getSettings } from "@/lib/settings";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Return") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  return <ReturnFlow initialCode={sp.code ?? ""} reasons={s.returnReasons} />;
}
