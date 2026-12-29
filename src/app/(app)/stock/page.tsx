import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, isSupervisor, isOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { stockWhere, statusOptions, whereLabel, millInclude, rootMill, type StockFilter } from "@/lib/stockQuery";
import { fmtDate } from "@/lib/dates";
import { StockTable, type StockRow } from "@/components/StockTable";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Find stock") };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<StockFilter> }) {
  const user = await requireUser();
  const { lang, t } = await getT();
  const f = await searchParams;
  const s = await getSettings();
  const owner = isOwner(user);
  const where = stockWhere(f, owner);
  const [items, agg, racks] = await Promise.all([
    prisma.item.findMany({ where, include: { rack: { select: { code: true, name: true } }, ...(owner ? millInclude : {}) }, orderBy: [{ createdAt: "desc" }, { code: "asc" }], take: 500 }),
    prisma.item.aggregate({ where, _count: true, _sum: { leftCm: true } }),
    prisma.rack.findMany({ where: { active: true }, select: { code: true }, orderBy: { code: "asc" } }),
  ]);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const rows: StockRow[] = items.map((i) => {
    const mill = owner ? rootMill(i as never) : null;
    return {
      code: i.code, rollNo: i.rollNo, kind: i.kind, status: i.status, category: i.category, count: i.count, leftCm: i.leftCm, usableCm: i.usableCm,
      where: whereLabel(i, s), cameIn: fmtDate(i.createdAt, lang), millRollNo: mill?.rollNo ?? null, materialNo: mill?.materialNo ?? null,
    };
  });
  const more = !!(f.kind || f.category || f.rack);

  return (
    <div className="stock-page">
      {/* The search pane stays put; only the results scroll (her ask, Dec 26). */}
      <div className="stock-search sticky top-[52px] z-20 -mx-3 bg-paper/95 px-3 pb-2 pt-1 backdrop-blur sm:-mx-6 sm:px-6 lg:top-0 lg:-mx-5 lg:px-5 lg:pt-1">
        <form className="card grid grid-cols-2 items-end gap-2 p-2.5 sm:grid-cols-4 lg:grid-cols-6">
          <label className="col-span-2 block"><span className="label">{t("Unique no., roll no., material no. or * for all")}</span><input name="q" defaultValue={f.q} className="input input-sm" placeholder="R7KQ2M4, 1042 or *" /></label>
          <Sel name="status" label={t("Where")} value={f.status} options={statusOptions(s)} />
          <Sel name="cloth" label={t("Shirting or suiting")} value={f.cloth} options={[["", t("Both")], ["shirting", t("Shirting")], ["suiting", t("k_SUITING")]]} />
          <div className="col-span-2 flex gap-1.5">
            <button className="btn btn-primary btn-sm flex-1">{t("search")}</button>
            <Link href="/stock?q=*" className="btn btn-sm">{t("All")}</Link>
            <Link href="/stock" className="btn btn-sm">{t("Clear")}</Link>
          </div>
          <details className="col-span-full" open={more}>
            <summary className="cursor-pointer select-none text-xs font-semibold text-slate-500">{t("More filters")}</summary>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Sel name="kind" label={t("Form")} value={f.kind} options={[["", t("All")], ...["ROLL", "TAGA", "THAAN", "CUT", "SUITING"].map((x) => [x, t(`k_${x}`)] as [string, string])]} />
              <Sel name="category" label={t("category")} value={f.category} options={[["", t("All")], ...s.categories.map((c) => [c, c] as [string, string])]} />
              <Sel name="rack" label={t("Location")} value={f.rack} options={[["", t("All")], ...racks.map((r) => [r.code, r.code] as [string, string])]} />
            </div>
          </details>
        </form>
      </div>
      <StockTable rows={rows} owner={owner} total={agg._count} meters={agg._sum.leftCm ?? 0} excelHref={`/api/export/stock?${qs}`} title={t("Find stock")} />
    </div>
  );
}

function Sel({ name, label, value, options }: { name: string; label: string; value?: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select name={name} defaultValue={value ?? ""} className="input input-sm">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
