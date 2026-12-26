import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { ScanScreen, type SendChoice } from "@/components/flows/ScanScreen";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Scan") };
}

export default async function ScanPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const sp = await searchParams;
  const s = await getSettings();
  // The client's quick buttons: dispatch, retail, online, then each warehouse.
  const order = ["dispatch", "retail", "online"];
  const dests: SendChoice[] = [
    ...order.map((k) => s.destinations.find((d) => d.key === k)).filter((d) => !!d),
    ...s.destinations.filter((d) => d.store),
    ...s.destinations.filter((d) => d.key === "discard"),
  ].map((d) => ({
    key: d.key, label: d.label, refLabel: d.refLabel, refRequired: d.refRequired, store: !!d.store, suiting: d.suiting,
    types: d.key === "online" ? s.platforms : d.key === "dispatch" ? s.dispatchTypes : [],
  }));
  return <ScanScreen initial={sp.code ?? ""} dests={dests} />;
}
