import { redirect } from "next/navigation";
import { getT } from "@/lib/lang";
import { PutAway } from "@/components/flows/PutAway";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Put in rack") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ rack?: string; code?: string; mode?: string }> }) {
  const sp = await searchParams;
  if (sp.mode === "move") redirect(sp.code ? `/take-out?code=${encodeURIComponent(sp.code)}` : "/take-out");
  return <PutAway initialRack={sp.rack ?? ""} initialCode={sp.code ?? ""} move={false} />;
}
