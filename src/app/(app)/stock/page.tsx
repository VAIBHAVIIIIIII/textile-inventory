import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, isSupervisor, isOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { stockWhere, type StockFilter } from "@/lib/stockQuery";
import { fmtDate } from "@/lib/dates";
import { mtr } from "@/lib/meters";
import { Code, KindPill, PageHead, StatusPill, Stat } from "@/components/ui";
import { IconDownload, IconSearch } from "@/components/icons";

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
  const where = stockWhere(f, isOwner(user));
  const [items, agg, racks] = await Promise.all([
    prisma.item.findMany({ where, include: { rack: { select: { code: true } } }, orderBy: [{ createdAt: "desc" }, { code: "asc" }], take: 300 }),
    prisma.item.aggregate({ where, _count: true, _sum: { leftCm: true } }),
    prisma.rack.findMany({ where: { active: true }, select: { code: true }, orderBy: { code: "asc" } }),
  ]);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();
  const destLabel = (k: string | null) => (k ? t(s.destinations.find((d) => d.key === k)?.label ?? k) : "");

  return (
    <div>
      <PageHead icon={<IconSearch className="h-8 w-8" />} k="find" tone="bg-ink" lang={lang}>
        {isSupervisor(user) && <a href={`/api/export/stock?${qs}`} className="btn border-white bg-white text-ink"><IconDownload className="h-5 w-5" /> {t("Excel (CSV)")}</a>}
      </PageHead>
      <form className="card card-pad mb-4 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        <label className="col-span-2 block"><span className="label">{t("search")}: {t("code or material no.")}</span><input name="q" defaultValue={f.q} className="input" placeholder="R7KQ2M4" /></label>
        <Sel name="status" label={t("status")} value={f.status} options={[["", t("In the godown")], ["all", t("Everything")], ...["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "SENT", "RETURNED", "DAMAGED", "FINISHED"].map((x) => [x, t(`st_${x}`)] as [string, string])]} />
        <Sel name="kind" label={t("kind")} value={f.kind} options={[["", t("All")], ...["ROLL", "SUITING", "TAGA", "THAAN", "CUT"].map((x) => [x, t(`k_${x}`)] as [string, string])]} />
        <Sel name="category" label={t("category")} value={f.category} options={[["", t("All")], ...s.categories.map((c) => [c, c] as [string, string])]} />
        <Sel name="rack" label={t("rack")} value={f.rack} options={[["", t("All")], ...racks.map((r) => [r.code, r.code] as [string, string])]} />
        <label className="block"><span className="label">{t("At least (m)")}</span><input name="min" defaultValue={f.min} inputMode="decimal" className="input" /></label>
        <div className="col-span-2 flex gap-2 md:col-span-4 lg:col-span-7">
          <button className="btn btn-primary btn-lg">{t("search")}</button>
          <Link href="/stock" className="btn btn-lg">{t("Clear")}</Link>
        </div>
      </form>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-lg">
        <Stat label={t("Pieces")} value={agg._count} />
        <Stat label={t("metersLeft")} value={mtr(agg._sum.leftCm ?? 0)} />
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("code")}</th><th>{t("kind")}</th><th>{t("category")}</th><th className="num">{t("count")}</th><th className="num">{t("metersLeft")}</th><th>{t("status")}</th><th>{t("rack")} / {t("sent to")}</th><th>{t("Came in")}</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className="text-lg"><Code code={i.code} /></td>
                <td><KindPill k={i.kind} lang={lang} /></td>
                <td className="text-lg font-extrabold">{i.category}</td>
                <td className="num">{i.count ?? "—"}</td>
                <td className="num text-lg font-extrabold">{mtr(i.leftCm)}<div className="text-xs font-normal text-slate-500">of {mtr(i.usableCm)}</div></td>
                <td><StatusPill s={i.status} lang={lang} /></td>
                <td className="code">{i.status === "SENT" ? <span className="font-sans font-bold">{destLabel(i.destination)}</span> : i.rack?.code ?? "—"}</td>
                <td className="whitespace-nowrap text-sm">{fmtDate(i.createdAt, lang)}</td>
              </tr>
            ))}
            {!items.length && <tr><td colSpan={8} className="p-8 text-center text-lg text-slate-500">{t("Nothing found.")}</td></tr>}
          </tbody>
        </table>
        {agg._count > items.length && <div className="p-3 text-center text-slate-500">{t("Showing the newest {n} of {total}. Narrow the search to see the rest.", { n: items.length, total: agg._count })}</div>}
      </div>
    </div>
  );
}

function Sel({ name, label, value, options }: { name: string; label: string; value?: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select name={name} defaultValue={value ?? ""} className="input">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
