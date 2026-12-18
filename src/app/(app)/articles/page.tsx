import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { stockByArticleRack } from "@/lib/services/stock";
import { d, num } from "@/lib/decimal";
import { fmtINR, fmtM } from "@/lib/format";
import { Alert, Card, Empty, PageHeader, TableWrap } from "@/components/ui";

export const metadata = { title: "Articles" };

export default async function Articles({ searchParams }: { searchParams: Promise<{ q?: string; material?: string; filter?: string; notice?: string }> }) {
  const sp = await searchParams;
  const q = sp.q?.trim();
  const where: Prisma.ArticleWhereInput = {
    ...(q ? { OR: [{ articleNo: { contains: q, mode: "insensitive" } }, { name: { contains: q, mode: "insensitive" } }, { colour: { contains: q, mode: "insensitive" } }] } : {}),
    ...(sp.material ? { materialTypeId: Number(sp.material) } : {}),
    ...(sp.filter === "hidden" ? { active: false } : { active: true }),
  };
  const [articles, materials, stock, racks] = await Promise.all([
    prisma.article.findMany({ where, include: { materialType: true }, orderBy: { articleNo: "asc" } }),
    prisma.materialType.findMany({ orderBy: { name: "asc" } }),
    stockByArticleRack(),
    prisma.rack.findMany(),
  ]);
  const rackNo = new Map(racks.map((r) => [r.id, r.rackNo]));
  const rows = articles
    .map((a) => {
      const parts = stock.filter((s) => s.articleId === a.id);
      const total = parts.reduce((acc, s) => acc.plus(s.meters), d(0));
      return { a, total, racks: parts.sort((x, y) => num(y.meters) - num(x.meters)).map((s) => `${rackNo.get(s.rackId)} (${num(s.meters)})`) };
    })
    .filter((r) => sp.filter !== "low" || r.total.lte(r.a.minStockM));

  return (
    <>
      <PageHeader title="Articles" subtitle={`${rows.length} articles · ${fmtM(rows.reduce((s, r) => s + num(r.total), 0))} in stock`}
        actions={<Link href="/articles/new" className="btn btn-primary">Add article</Link>} />
      <Alert notice={sp.notice} />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search article no., name or colour" className="input max-w-xs" />
        <select name="material" defaultValue={sp.material ?? ""} className="input max-w-[180px]">
          <option value="">All materials</option>
          {materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <select name="filter" defaultValue={sp.filter ?? ""} className="input max-w-[160px]">
          <option value="">All active</option>
          <option value="low">Low stock only</option>
          <option value="hidden">Hidden articles</option>
        </select>
        <button className="btn">Filter</button>
      </form>
      <Card pad={false}>
        {rows.length === 0 ? <Empty>No articles match. <Link href="/articles/new" className="link">Add one</Link>.</Empty> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>Article no.</th><th>Name</th><th>Material</th><th>Colour</th><th className="num">Rate / m</th><th className="num">In stock</th><th>Racks (m)</th></tr></thead>
              <tbody>
                {rows.map(({ a, total, racks }) => {
                  const low = total.lte(a.minStockM);
                  return (
                    <tr key={a.id}>
                      <td><Link href={`/articles/${a.id}`} className="link">{a.articleNo}</Link></td>
                      <td>{a.name}</td>
                      <td>{a.materialType.name}</td>
                      <td className="text-slate-500">{a.colour ?? "—"}</td>
                      <td className="num">{fmtINR(a.ratePerM)}</td>
                      <td className={`num font-semibold ${low ? "text-amber-600" : ""}`}>{fmtM(total)}{low && <span className="ml-1 text-xs">low</span>}</td>
                      <td className="text-xs text-slate-500">{racks.join(", ") || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    </>
  );
}
