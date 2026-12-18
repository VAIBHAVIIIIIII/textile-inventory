import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtM } from "@/lib/format";
import { deleteSku, saveChannel, saveSku } from "@/app/actions/channels";
import { Alert, Card, ChannelBadge, Empty, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "SKU mapping" };

export default async function SkuPage({ searchParams }: {
  searchParams: Promise<{ channelId?: string; articleId?: string; sku?: string; edit?: string; error?: string; notice?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const channelFilter = Number(sp.channelId) || undefined;
  const articleFilter = Number(sp.articleId) || undefined;
  const [channels, articles, racks, skus, pending, editing] = await Promise.all([
    prisma.channel.findMany({ orderBy: { id: "asc" } }),
    prisma.article.findMany({ where: { active: true }, orderBy: { articleNo: "asc" } }),
    prisma.rack.findMany({ orderBy: { rackNo: "asc" } }),
    prisma.channelSku.findMany({
      where: { channelId: channelFilter, articleId: articleFilter },
      include: { channel: true, article: true, rack: true, _count: { select: { lines: true } } },
      orderBy: [{ channelId: "asc" }, { platformSku: "asc" }],
    }),
    prisma.channelOrderLine.groupBy({
      by: ["platformSku"], where: { channelSkuId: null, order: { status: { not: "CANCELLED" } } },
      _sum: { qty: true }, _count: true,
    }),
    sp.edit ? prisma.channelSku.findUnique({ where: { id: Number(sp.edit) || 0 } }) : null,
  ]);
  // which channel each unmapped SKU belongs to
  const pendingLines = pending.length ? await prisma.channelOrderLine.findMany({
    where: { channelSkuId: null, platformSku: { in: pending.map((p) => p.platformSku) } },
    select: { platformSku: true, productTitle: true, order: { select: { channelId: true } } }, distinct: ["platformSku"],
  }) : [];
  const unmapped = pending.map((p) => {
    const l = pendingLines.find((x) => x.platformSku === p.platformSku);
    return { sku: p.platformSku, title: l?.productTitle, channelId: l?.order.channelId, units: p._sum.qty ?? 0, lines: p._count };
  });
  const form = {
    channelId: editing?.channelId ?? Number(sp.channelId) ?? channels[0]?.id,
    platformSku: editing?.platformSku ?? sp.sku ?? "",
    title: editing?.title ?? unmapped.find((u) => u.sku === sp.sku)?.title ?? "",
    articleId: editing?.articleId ?? articleFilter,
    metersPerUnit: editing ? String(editing.metersPerUnit) : "",
    rackId: editing?.rackId ?? undefined,
  };

  return (
    <>
      <PageHeader title="SKU mapping"
        subtitle="Tell the app which article each marketplace listing is cut from and how many meters one unit uses. Orders then take the right meters off the rack."
        actions={<Link href="/channels" className="btn">Back to orders</Link>} />
      <Alert error={sp.error} notice={sp.notice} />

      {unmapped.length > 0 && (
        <Card title={`SKUs waiting to be mapped (${unmapped.length})`} className="mb-6 border-amber-200">
          <p className="mb-3 text-sm text-slate-600">These SKUs came in on orders but aren&apos;t linked to an article, so their stock hasn&apos;t been taken off yet. Map them and the earlier orders catch up.</p>
          <div className="flex flex-wrap gap-2">
            {unmapped.map((u) => (
              <Link key={u.sku} href={`/channels/skus?channelId=${u.channelId ?? ""}&sku=${encodeURIComponent(u.sku)}#form`} className="btn btn-sm">
                <span className="font-mono">{u.sku}</span> · {u.units} unit{u.units === 1 ? "" : "s"} waiting
              </Link>
            ))}
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Mapped SKUs" pad={false} className="lg:col-span-2"
          actions={<form className="flex gap-2">
            <select name="channelId" defaultValue={sp.channelId ?? ""} className="input py-1 text-xs"><option value="">All channels</option>{channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <button className="btn btn-sm">Show</button>
          </form>}>
          {skus.length === 0 ? <Empty>No SKUs mapped here yet.</Empty> : (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>Channel</th><th>SKU</th><th>Article</th><th className="num">Meters / unit</th><th>Pick from</th><th className="num">Orders</th><th></th></tr></thead>
                <tbody>{skus.map((s) => (
                  <tr key={s.id}>
                    <td><ChannelBadge code={s.channel.code} name={s.channel.name} /></td>
                    <td><div className="font-mono text-xs">{s.platformSku}</div>{s.title && <div className="text-xs text-slate-500">{s.title}</div>}</td>
                    <td><Link href={`/articles/${s.articleId}`} className="link">{s.article.articleNo}</Link> <span className="text-slate-500">{s.article.name}</span></td>
                    <td className="num">{fmtM(s.metersPerUnit)}</td>
                    <td>{s.rack?.rackNo ?? <span className="text-slate-400">dispatch rack</span>}</td>
                    <td className="num">{s._count.lines}</td>
                    <td className="whitespace-nowrap text-right">
                      <Link href={`/channels/skus?edit=${s.id}#form`} className="link text-xs">Edit</Link>
                      {s._count.lines === 0 && (
                        <form action={deleteSku} className="ml-2 inline">
                          <input type="hidden" name="id" value={s.id} />
                          <SubmitButton className="text-xs text-rose-600 hover:underline" pendingText="…" confirm="Remove this SKU mapping?">Remove</SubmitButton>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrap>
          )}
        </Card>

        <div className="space-y-6">
          <Card title={editing ? "Edit SKU" : "Add a SKU"}>
            <form action={saveSku} id="form" className="space-y-3" key={`${editing?.id ?? "new"}-${form.platformSku}`}>
              <input type="hidden" name="back" value="/channels/skus" />
              <label className="block"><span className="label">Channel</span>
                <select name="channelId" defaultValue={form.channelId} className="input" disabled={!!editing}>
                  {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {editing && <input type="hidden" name="channelId" value={editing.channelId} />}
              </label>
              <label className="block"><span className="label">Platform SKU</span>
                <input name="platformSku" defaultValue={form.platformSku} readOnly={!!editing} required className="input font-mono" placeholder="e.g. AMZ-CT101-2.5M" /></label>
              <label className="block"><span className="label">Listing title (optional)</span>
                <input name="title" defaultValue={form.title ?? ""} className="input" /></label>
              <label className="block"><span className="label">Cut from article</span>
                <select name="articleId" defaultValue={form.articleId ?? ""} required className="input">
                  <option value="">Pick an article</option>
                  {articles.map((a) => <option key={a.id} value={a.id}>{a.articleNo} · {a.name}</option>)}
                </select></label>
              <label className="block"><span className="label">Meters per unit sold</span>
                <input name="metersPerUnit" type="number" step="0.01" min="0.01" defaultValue={form.metersPerUnit} required className="input" placeholder="e.g. 2.5" /></label>
              <label className="block"><span className="label">Pick from rack (optional)</span>
                <select name="rackId" defaultValue={form.rackId ?? ""} className="input">
                  <option value="">Channel&apos;s dispatch rack, then whichever has stock</option>
                  {racks.map((r) => <option key={r.id} value={r.id}>{r.rackNo}{r.location ? ` · ${r.location}` : ""}</option>)}
                </select></label>
              <SubmitButton>Save SKU</SubmitButton>
              {editing && <Link href="/channels/skus" className="btn ml-2">Cancel</Link>}
            </form>
          </Card>

          <Card title="Dispatch rack per channel">
            <p className="mb-3 text-xs text-slate-500">Marketplace orders take meters from this rack first.</p>
            <div className="space-y-2">
              {channels.map((c) => (
                <form key={c.id} action={saveChannel} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={c.id} />
                  <span className="w-20 text-sm">{c.name}</span>
                  <select name="defaultRackId" defaultValue={c.defaultRackId ?? ""} className="input py-1 text-sm">
                    <option value="">None</option>
                    {racks.map((r) => <option key={r.id} value={r.id}>{r.rackNo}</option>)}
                  </select>
                  <SubmitButton className="btn btn-sm">Save</SubmitButton>
                </form>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
