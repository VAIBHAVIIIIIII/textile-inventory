import { getT } from "@/lib/lang";
import { TakeOut } from "@/components/flows/TakeOut";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Take out") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  return <TakeOut initialCode={sp.code ?? ""} />;
}
