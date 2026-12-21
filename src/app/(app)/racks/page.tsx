import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, isSupervisor } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { mtr } from "@/lib/meters";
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
  const groups = [
    { name: t("Racks"), list: racks.filter((r) => r.godown === "MAIN" && !r.name) },
    { name: t("Spots (open area, under the table)"), list: racks.filter((r) => r.name) },
    // Vadgaon has no racks now; older Vadgaon racks still show until switched off.
    { name: t("Vadgaon racks (old)"), list: racks.filter((r) => r.godown === "VADGAON" && !r.name) },
  ].filter((g) => g.list.length);
  const vadgaon = await prisma.item.aggregate({ where: { status: "AT_VADGAON" }, _count: true, _sum: { leftCm: true } });
  const maxCm = Math.max(1, ...sums.map((x) => x._sum.leftCm ?? 0));

  return (
    <div className="space-y-5">
      <PageHead icon={<IconRacks className="h-8 w-8" />} k="racks" tone="bg-ink" lang={lang}>
        {isSupervisor(user) && <Link href={`/labels/print?codes=${racks.map((r) => r.code).join(",")}`} className="btn border-white bg-white text-ink"><IconPrinter className="h-5 w-5" /> {t("All rack labels")}</Link>}
      </PageHead>
      {groups.map((g) => (
        <section key={g.name}>
          <h2 className="mb-2 text-xl">{g.name}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {g.list.map((r) => {
              const x = by.get(r.id);
              const n = x?._count ?? 0;
              const cm = x?._sum.leftCm ?? 0;
              return (
                <Link key={r.id} href={`/racks/${r.code}`} className={`rounded-2xl p-4 shadow-sm ring-2 hover:brightness-95 ${n ? "bg-white ring-slate-200" : "bg-slate-50 ring-dashed ring-slate-200"}`}>
                  <div className="code text-2xl">{r.code}</div>
                  {r.name && <div className="text-base font-bold text-slate-600">{t(r.name)}</div>}
                  <div className="mt-1 text-lg font-bold">{n ? t(n === 1 ? "{n} piece" : "{n} pieces", { n }) : t("Empty")}</div>
                  <div className="text-base text-slate-600">{n ? mtr(cm) : "\u00a0"}</div>
                  <div className="mt-2 h-2 rounded-full bg-slate-200"><div className="h-2 rounded-full bg-put" style={{ width: `${Math.round((cm / maxCm) * 100)}%` }} /></div>
                </Link>
              );
            })}
          </div>
        </section>
      ))}
      <section>
        <h2 className="mb-2 text-xl">{t("Vadgaon godown")}</h2>
        <Link href="/stock?status=AT_VADGAON" className="block max-w-md rounded-2xl bg-white p-4 shadow-sm ring-2 ring-cyan-200 hover:brightness-95">
          <div className="text-2xl font-extrabold">{t(vadgaon._count === 1 ? "{n} piece" : "{n} pieces", { n: vadgaon._count })} · {mtr(vadgaon._sum.leftCm ?? 0)}</div>
          <div className="text-base text-slate-600">{t("No racks there. Pieces sent to Vadgaon stay in stock until they are sent on or brought back.")}</div>
        </Link>
      </section>
      {!racks.length && <p className="text-lg">{t("No racks yet.")}</p>}
      {isSupervisor(user) && <AddRacks />}
    </div>
  );
}
