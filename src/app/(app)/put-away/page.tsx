import { PutAway } from "@/components/flows/PutAway";

export const metadata = { title: "Put in rack" };

export default async function Page({ searchParams }: { searchParams: Promise<{ rack?: string; code?: string; mode?: string }> }) {
  const sp = await searchParams;
  return <PutAway initialRack={sp.rack ?? ""} initialCode={sp.code ?? ""} move={sp.mode === "move"} />;
}
