import { InvoiceList } from "@/components/InvoiceList";
export const metadata = { title: "Purchases" };
export default async function Purchases({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; q?: string; notice?: string }> }) {
  return <InvoiceList kind="PURCHASE" sp={await searchParams} />;
}
