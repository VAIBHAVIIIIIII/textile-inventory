import { InvoiceList } from "@/components/InvoiceList";
export const metadata = { title: "Sales" };
export default async function Sales({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; q?: string; notice?: string }> }) {
  return <InvoiceList kind="SALE" sp={await searchParams} />;
}
