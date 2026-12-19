import { ScanScreen } from "@/components/flows/ScanScreen";

export const metadata = { title: "Scan" };

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  return <ScanScreen initial={sp.code ?? ""} />;
}
