import Link from "next/link";
import { BillForm } from "@/components/BillForm";
import { Alert, PageHeader } from "@/components/ui";
export const metadata = { title: "New sale" };
export default async function NewSale({ searchParams }: { searchParams: Promise<{ error?: string; partyId?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="New sale" subtitle="Makes a GST bill and takes the meters off the chosen racks"
        actions={<Link href="/parties/new?type=CUSTOMER" className="btn">New customer</Link>} />
      <Alert error={sp.error} />
      <BillForm mode="sale" defaultPartyId={sp.partyId ? Number(sp.partyId) : undefined} />
    </>
  );
}
