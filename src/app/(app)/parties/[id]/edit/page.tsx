import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { PartyForm } from "@/components/PartyForm";
import { Alert, PageHeader } from "@/components/ui";
export default async function EditParty({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const party = await prisma.party.findUnique({ where: { id: Number((await params).id) } });
  if (!party) notFound();
  const sp = await searchParams;
  return (<><PageHeader title={`Edit ${party.name}`} /><Alert error={sp.error} /><PartyForm party={party} /></>);
}
