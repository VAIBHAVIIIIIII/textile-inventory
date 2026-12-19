import { TakeOut } from "@/components/flows/TakeOut";

export const metadata = { title: "Take out" };

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  return <TakeOut initialCode={sp.code ?? ""} />;
}
