import { ReturnFlow } from "@/components/flows/ReturnFlow";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Return" };

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  return <ReturnFlow initialCode={sp.code ?? ""} reasons={s.returnReasons} />;
}
