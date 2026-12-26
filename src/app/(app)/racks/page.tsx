import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, isSupervisor } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { LocationBoard } from "@/components/LocationBoard";
import { PageHead } from "@/components/ui";
import { AddRacks } from "@/components/AddRacks";
import { IconPrinter, IconRacks } from "@/components/icons";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Racks") };
}
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requireUser();
  const { lang, t } = await getT();
  const racks = await prisma.rack.findMany({ where: { active: true }, orderBy: [{ godown: "asc" }, { row: "asc" }, { shelf: "asc" }] });
  const sums = await prisma.item.groupBy({ by: ["rackId"], where: { rackId: { not: null } }, _count: true, _sum: { leftCm: true } });
  const by = new Map(sums.map((x) => [x.rackId, x]));
  const s = await getSettings();
  const loc = (r: (typeof racks)[number]) => ({ code: r.code, name: r.name, pieces: by.get(r.id)?._count ?? 0, cm: by.get(r.id)?._sum.leftCm ?? 0 });
  const groups = [
    { title: t("Racks"), list: racks.filter((r) => r.godown === "MAIN" && !r.name).map(loc) },
    { title: t("Spots (open area, under the table)"), list: racks.filter((r) => r.name).map(loc) },
    // Vadgaon has no racks now; older Vadgaon racks still show until switched off.
    { title: t("Vadgaon racks (old)"), list: racks.filter((r) => r.godown === "VADGAON" && !r.name).map(loc) },
  ].filter((g) => g.list.length);
  const atStores = await prisma.item.groupBy({ by: ["destination"], where: { status: "AT_VADGAON" }, _count: true, _sum: { leftCm: true } });
  const stores = s.destinations.filter((d) => d.store).map((d) => {
    const rows = atStores.filter((x) => (x.destination ?? "vadgaon") === d.key);
    return { key: d.key, label: d.label, pieces: rows.reduce((a, x) => a + x._count, 0), cm: rows.reduce((a, x) => a + (x._sum.leftCm ?? 0), 0) };
  });

  return (
    <div className="space-y-5">
      <PageHead icon={<IconRacks />} k="racks" tone="bg-ink" lang={lang}>
        {isSupervisor(user) && <Link href={`/labels/print?codes=${racks.map((r) => r.code).join(",")}`} className="btn btn-sm"><IconPrinter className="h-4 w-4" /> {t("All rack labels")}</Link>}
      </PageHead>
      <LocationBoard groups={groups} stores={stores} />
      {!racks.length && <p className="text-lg">{t("No racks yet.")}</p>}
      {isSupervisor(user) && <AddRacks />}
    </div>
  );
}
