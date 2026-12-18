import { PartyForm } from "@/components/PartyForm";
import { Alert, PageHeader } from "@/components/ui";
export const metadata = { title: "New customer or supplier" };
export default async function NewParty({ searchParams }: { searchParams: Promise<{ error?: string; type?: string }> }) {
  const sp = await searchParams;
  return (<><PageHeader title={sp.type === "SUPPLIER" ? "New supplier" : "New customer"} /><Alert error={sp.error} /><PartyForm defaultType={sp.type} /></>);
}
