import { getT } from "@/lib/lang";
import { ScanScreen } from "@/components/flows/ScanScreen";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Scan") };
}

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  return <ScanScreen initial={sp.code ?? ""} />;
}
