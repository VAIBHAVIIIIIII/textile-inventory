import Link from "next/link";
import { BillForm } from "@/components/BillForm";
import { Alert, PageHeader } from "@/components/ui";
export const metadata = { title: "New purchase" };
export default async function NewPurchase({ searchParams }: { searchParams: Promise<{ error?: string; partyId?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="New purchase" subtitle="Enter a supplier's bill; the meters are added to the racks you pick"
        actions={<Link href="/parties/new?type=SUPPLIER" className="btn">New supplier</Link>} />
      <Alert error={sp.error} />
      <BillForm mode="purchase" defaultPartyId={sp.partyId ? Number(sp.partyId) : undefined} />
    </>
  );
}
