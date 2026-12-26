import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, isSupervisor, isOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { stockWhere, statusOptions, whereLabel, millInclude, rootMill, type StockFilter } from "@/lib/stockQuery";
import { fmtDate } from "@/lib/dates";
import { PageHead } from "@/components/ui";
import { IconSearch } from "@/components/icons";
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
      code: i.code, kind: i.kind, status: i.status, category: i.category, count: i.count, leftCm: i.leftCm, usableCm: i.usableCm,
      where: whereLabel(i, s), cameIn: fmtDate(i.createdAt, lang), rollNo: mill?.rollNo ?? null, materialNo: mill?.materialNo ?? null,
    };
  });

  return (
    <div>
      <PageHead icon={<IconSearch />} k="find" tone="bg-ink" lang={lang} />
      <form className="card mb-4 grid grid-cols-2 gap-2.5 p-3 sm:p-4 md:grid-cols-4 lg:grid-cols-7">
        <label className="col-span-2 block"><span className="label">{t("search")}: {t("code or material no.")} · {t("* for all stock")}</span><input name="q" defaultValue={f.q} className="input input-sm" placeholder="R7KQ2M4 or *" /></label>
        <Sel name="status" label={t("status")} value={f.status} options={statusOptions(s).map(([k, v]) => [k, t(v)] as [string, string])} />
        <Sel name="cloth" label={t("Shirting or suiting")} value={f.cloth} options={[["", t("Both")], ["shirting", t("Shirting")], ["suiting", t("k_SUITING")]]} />
        <Sel name="kind" label={t("Type")} value={f.kind} options={[["", t("All")], ...["ROLL", "SUITING", "TAGA", "THAAN", "CUT"].map((x) => [x, t(`k_${x}`)] as [string, string])]} />
        <Sel name="category" label={t("category")} value={f.category} options={[["", t("All")], ...s.categories.map((c) => [c, c] as [string, string])]} />
        <Sel name="rack" label={t("rack")} value={f.rack} options={[["", t("All")], ...racks.map((r) => [r.code, r.code] as [string, string])]} />
        <label className="block"><span className="label">{t("At least (m) – meters")}</span><input name="min" defaultValue={f.min} inputMode="decimal" className="input input-sm" /></label>
        <div className="col-span-2 flex items-end gap-2 md:col-span-3 lg:col-span-6">
          <button className="btn btn-primary min-h-10 px-6">{t("search")}</button>
          <Link href="/stock" className="btn min-h-10">{t("Clear")}</Link>
          <Link href="/stock?q=*" className="btn min-h-10">{t("All stock")}</Link>
        </div>
      </form>
      <StockTable rows={rows} owner={owner} total={agg._count} meters={agg._sum.leftCm ?? 0} excelHref={isSupervisor(user) ? `/api/export/stock?${qs}` : null} title={t("Find stock")} />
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
