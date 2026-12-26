import { prisma } from "@/lib/db";
import { requireSupervisor, isOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { PageHead } from "@/components/ui";
import { IconGear } from "@/components/icons";
import { CategoriesManage, GodownsManage, LocationsManage, PrinterManage } from "@/components/ManageForms";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Manage") };
}
export const dynamic = "force-dynamic";

/** Her Manage tab (Dec 26): add and remove locations, categories and godowns in one place. */
export default async function Page() {
  const user = await requireSupervisor();
  const { lang, t } = await getT();
  const s = await getSettings();
  const [racks, counts, atStores] = await Promise.all([
    prisma.rack.findMany({ where: { active: true }, orderBy: [{ row: "asc" }, { shelf: "asc" }] }),
    prisma.item.groupBy({ by: ["rackId"], where: { rackId: { not: null } }, _count: true }),
    prisma.item.groupBy({ by: ["destination"], where: { status: "AT_VADGAON" }, _count: true }),
  ]);
  const n = new Map(counts.map((c) => [c.rackId, c._count]));
  const loc = (r: (typeof racks)[number]) => ({ id: r.id, code: r.code, name: r.name, pieces: n.get(r.id) ?? 0 });
  const Box = ({ title, children }: { title: string; children: React.ReactNode }) => (
    <section className="card card-pad"><h2 className="mb-2.5 text-base font-bold">{title}</h2>{children}</section>
  );
  return (
    <div className="space-y-3">
      <PageHead icon={<IconGear />} title={t("Manage")} sub={t("Locations, categories and godowns")} tone="bg-ink" lang={lang} />
      <Box title={t("Locations")}><LocationsManage racks={racks.filter((r) => !r.name).map(loc)} spots={racks.filter((r) => r.name).map(loc)} /></Box>
      <div className="grid gap-3 lg:grid-cols-2">
        <Box title={t("Categories")}><CategoriesManage categories={s.categories} /></Box>
        <Box title={t("Godowns")}><GodownsManage godowns={s.destinations.filter((d) => d.store).map((d) => ({ key: d.key, label: d.label, pieces: atStores.filter((x) => (x.destination ?? "vadgaon") === d.key).reduce((a, x) => a + x._count, 0) }))} /></Box>
      </div>
      {isOwner(user) && <Box title={t("Label printer on Wi-Fi")}><PrinterManage host={s.printerHost} port={s.printerPort} /></Box>}
    </div>
  );
}
