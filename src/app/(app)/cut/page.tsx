import { Cut } from "@/components/flows/Cut";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Cut" };

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  return <Cut initialCode={sp.code ?? ""} destinations={s.destinations.map((d) => ({ key: d.key, label: d.label }))} />;
}
