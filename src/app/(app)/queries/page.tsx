import Link from "next/link";
import type { Prisma, QueryCategory, QueryStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate, label } from "@/lib/format";
import { Alert, Badge, Bar, Card, ChannelBadge, Empty, PageHeader, TableWrap } from "@/components/ui";

export const metadata = { title: "Customer queries" };
const STATUSES: QueryStatus[] = ["OPEN", "WAITING", "CLOSED"];
const CATS: QueryCategory[] = ["SIZE", "COLOUR", "QUALITY", "DELIVERY", "RETURN", "BILLING", "OTHER"];

export default async function Queries({ searchParams }: {
  searchParams: Promise<{ status?: string; category?: string; material?: string; articleId?: string; q?: string; mine?: string; error?: string; notice?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const status = sp.status === "ALL" ? undefined : (STATUSES.includes(sp.status as QueryStatus) ? sp.status as QueryStatus : undefined);
  const openOnly = !sp.status;
  const where: Prisma.QueryWhereInput = {
    ...(openOnly ? { status: { not: "CLOSED" } } : status ? { status } : {}),
    ...(CATS.includes(sp.category as QueryCategory) ? { category: sp.category as QueryCategory } : {}),
    ...(sp.material ? { article: { materialTypeId: Number(sp.material) } } : {}),
    ...(sp.articleId ? { articleId: Number(sp.articleId) } : {}),
    ...(sp.mine ? { assignedToId: user.uid } : {}),
    ...(sp.q ? { OR: [
      { subject: { contains: sp.q, mode: "insensitive" } }, { customerName: { contains: sp.q, mode: "insensitive" } },
      { customerContact: { contains: sp.q } }, { order: { platformOrderId: { contains: sp.q, mode: "insensitive" } } },
    ] } : {}),
  };
  const [queries, materials, all] = await Promise.all([
    prisma.query.findMany({
      where, orderBy: [{ status: "asc" }, { openedAt: "desc" }], take: 200,
      include: { article: { include: { materialType: true } }, channel: true, order: true, assignedTo: true, _count: { select: { notes: true } } },
    }),
    prisma.materialType.findMany({ orderBy: { name: "asc" } }),
    prisma.query.findMany({ select: { category: true, status: true, article: { select: { materialType: { select: { id: true, name: true } } } } } }),
  ]);
  const byMaterial = new Map<string, { id?: number; total: number; open: number; cats: Map<string, number> }>();
  for (const q of all) {
    const m = q.article?.materialType;
    const key = m?.name ?? "Not linked to an article";
    const row = byMaterial.get(key) ?? { id: m?.id, total: 0, open: 0, cats: new Map() };
    row.total++;
    if (q.status !== "CLOSED") row.open++;
    row.cats.set(q.category, (row.cats.get(q.category) ?? 0) + 1);
    byMaterial.set(key, row);
  }
  const matRows = [...byMaterial.entries()].sort((a, b) => b[1].total - a[1].total);
  const maxM = Math.max(1, ...matRows.map(([, r]) => r.total));
  const catCounts = CATS.map((c) => ({ c, n: all.filter((q) => q.category === c).length })).filter((x) => x.n);

  return (
    <>
      <PageHeader title="Customer queries" subtitle="Every question or complaint, linked to the order and the material it is about."
        actions={<Link href="/queries/new" className="btn btn-primary">Log a query</Link>} />
      <Alert error={sp.error} notice={sp.notice} />

      <form className="mb-4 flex flex-wrap items-end gap-2">
        <label><span className="label">Status</span>
          <select name="status" defaultValue={sp.status ?? ""} className="input">
            <option value="">Not closed</option>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}<option value="ALL">All</option>
          </select></label>
        <label><span className="label">Category</span>
          <select name="category" defaultValue={sp.category ?? ""} className="input"><option value="">Any</option>{CATS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select></label>
        <label><span className="label">Material</span>
          <select name="material" defaultValue={sp.material ?? ""} className="input"><option value="">Any</option>{materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        <label><span className="label">Search</span><input name="q" defaultValue={sp.q} className="input" placeholder="Name, phone, order ID" /></label>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" name="mine" value="1" defaultChecked={!!sp.mine} /> Assigned to me</label>
        <button className="btn">Show</button>
      </form>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card pad={false} className="lg:col-span-2">
          {queries.length === 0 ? <Empty>No queries match.</Empty> : (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>Opened</th><th>Query</th><th>Customer</th><th>About</th><th>Owner</th><th>Status</th></tr></thead>
                <tbody>{queries.map((q) => (
                  <tr key={q.id}>
                    <td className="whitespace-nowrap text-slate-500">{fmtDate(q.openedAt)}</td>
                    <td><Link href={`/queries/${q.id}`} className="link">{q.subject}</Link>
                      <div className="text-xs text-slate-500">{label(q.category)} · {label(q.source)}{q._count.notes ? ` · ${q._count.notes} note${q._count.notes > 1 ? "s" : ""}` : ""}</div></td>
                    <td>{q.customerName ?? "—"}{q.customerContact && <div className="text-xs text-slate-500">{q.customerContact}</div>}</td>
                    <td className="text-xs">
                      {q.channel && <ChannelBadge code={q.channel.code} name={q.channel.name} />}
                      {q.order && <div><Link href={`/channels/orders/${q.order.id}`} className="link font-mono">{q.order.platformOrderId}</Link></div>}
                      {q.article && <div><Link href={`/articles/${q.article.id}`} className="link">{q.article.articleNo}</Link> <span className="text-slate-500">{q.article.materialType.name}</span></div>}
                    </td>
                    <td className="text-slate-600">{q.assignedTo?.name ?? "—"}</td>
                    <td><Badge value={q.status} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrap>
          )}
        </Card>

        <div className="space-y-6">
          <Card title="Queries by material">
            {matRows.length === 0 ? <p className="text-sm text-slate-500">Nothing logged yet.</p> : (
              <ul className="space-y-3 text-sm">
                {matRows.map(([name, r]) => {
                  const top = [...r.cats.entries()].sort((a, b) => b[1] - a[1])[0];
                  return (
                    <li key={name}>
                      <div className="flex justify-between">
                        {r.id ? <Link href={`/queries?status=ALL&material=${r.id}`} className="link">{name}</Link> : <span>{name}</span>}
                        <span className="text-slate-500">{r.total}{r.open ? ` · ${r.open} open` : ""}</span>
                      </div>
                      <Bar value={r.total} max={maxM} />
                      {top && <div className="mt-0.5 text-xs text-slate-500">Mostly {label(top[0]).toLowerCase()}</div>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card title="By category">
            <div className="flex flex-wrap gap-2">
              {catCounts.map(({ c, n }) => <Link key={c} href={`/queries?status=ALL&category=${c}`} className="badge border border-slate-200 bg-white text-slate-600">{label(c)} · {n}</Link>)}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
