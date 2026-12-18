import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate, fmtINR, fmtM } from "@/lib/format";
import { r2, d } from "@/lib/decimal";
import { inspectAction } from "@/app/actions/channels";
import { Alert, Badge, Card, ChannelBadge, Empty, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Returns" };

export default async function Returns({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string; channel?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const channelWhere = sp.channel ? { channel: { code: sp.channel } } : {};
  const include = { channel: true, restockedRack: true, orderLine: { include: { order: true, channelSku: { include: { article: true, rack: true } } } } } as const;
  const [toInspect, history, racks, channels, all] = await Promise.all([
    prisma.return.findMany({ where: { status: "TO_INSPECT", ...channelWhere }, include, orderBy: { createdAt: "asc" } }),
    prisma.return.findMany({ where: { status: { not: "TO_INSPECT" }, ...channelWhere }, include, orderBy: { inspectedAt: "desc" }, take: 50 }),
    prisma.rack.findMany({ orderBy: { rackNo: "asc" } }),
    prisma.channel.findMany({ orderBy: { id: "asc" } }),
    prisma.return.findMany({ where: channelWhere, include: { orderLine: { include: { channelSku: { include: { article: true } } } } } }),
  ]);

  // returns per article, to spot materials that keep coming back
  const byArticle = new Map<string, { id?: number; name: string; count: number; damaged: number; reasons: Map<string, number> }>();
  for (const r of all) {
    const a = r.orderLine.channelSku?.article;
    const key = a ? a.articleNo : `SKU ${r.orderLine.platformSku}`;
    const row = byArticle.get(key) ?? { id: a?.id, name: a ? `${a.articleNo} ${a.name}` : key, count: 0, damaged: 0, reasons: new Map() };
    row.count += r.qty;
    if (r.status === "DAMAGED") row.damaged += r.qty;
    const reason = r.kind === "COURIER_RTO" ? "Courier return (not delivered)" : (r.reason || "No reason given");
    row.reasons.set(reason, (row.reasons.get(reason) ?? 0) + 1);
    byArticle.set(key, row);
  }
  const articleRows = [...byArticle.values()].sort((a, b) => b.count - a.count);

  return (
    <>
      <PageHeader title="Returns" subtitle="Check each return when the parcel arrives. Good cloth goes back on a rack; damaged cloth is written off and doesn't come back into stock."
        actions={<Link href="/channels/import" className="btn">Import returns report</Link>} />
      <Alert error={sp.error} notice={sp.notice} />
      <div className="mb-4 flex flex-wrap gap-2 text-xs">
        <Link href="/returns" className={`badge border ${!sp.channel ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 bg-white"}`}>All channels</Link>
        {channels.map((c) => <Link key={c.id} href={`/returns?channel=${c.code}`} className={`badge border ${sp.channel === c.code ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 bg-white"}`}>{c.name}</Link>)}
      </div>

      <Card title={`To check (${toInspect.length})`} pad={false}>
        {toInspect.length === 0 ? <Empty>Nothing waiting. New returns show up here after you import a returns report.</Empty> : (
          <ul className="divide-y divide-slate-100">
            {toInspect.map((r) => {
              const sku = r.orderLine.channelSku;
              const meters = sku ? r2(d(sku.metersPerUnit).times(r.qty)) : null;
              const suggestedRack = sku?.rackId;
              return (
                <li key={r.id} className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_auto] md:items-center">
                  <div className="text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <ChannelBadge code={r.channel.code} name={r.channel.name} />
                      <Link href={`/channels/orders/${r.orderLine.orderId}`} className="link font-mono text-xs">{r.orderLine.order.platformOrderId}</Link>
                      {r.kind === "COURIER_RTO" && <Badge value="COURIER_RTO" text="Courier return" />}
                    </div>
                    <div className="mt-1">
                      {r.qty} × <span className="font-mono text-xs">{r.orderLine.platformSku}</span>
                      {sku ? <> → <Link href={`/articles/${sku.articleId}`} className="link">{sku.article.articleNo} {sku.article.name}</Link> ({fmtM(meters!)})</>
                        : <Link href={`/channels/skus?channelId=${r.channelId}&sku=${encodeURIComponent(r.orderLine.platformSku)}`} className="ml-1 badge bg-amber-50 text-amber-700">Map SKU first</Link>}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {r.reason ?? "No reason given"} · logged {fmtDate(r.createdAt)}
                      {user.role === "OWNER" && r.refundAmount ? ` · refund ${fmtINR(r.refundAmount)}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <form action={inspectAction} className="flex items-center gap-2">
                      <input type="hidden" name="returnId" value={r.id} />
                      <input type="hidden" name="condition" value="GOOD" />
                      <select name="rackId" defaultValue={suggestedRack ?? r.channel.defaultRackId ?? ""} className="input py-1 text-sm" disabled={!sku} required>
                        <option value="">Rack…</option>
                        {racks.map((k) => <option key={k.id} value={k.id}>{k.rackNo}</option>)}
                      </select>
                      <SubmitButton className="btn btn-sm btn-primary" pendingText="…">Good, restock</SubmitButton>
                    </form>
                    <form action={inspectAction}>
                      <input type="hidden" name="returnId" value={r.id} />
                      <input type="hidden" name="condition" value="DAMAGED" />
                      <SubmitButton className="btn btn-sm" pendingText="…" confirm="Mark as damaged? The cloth won't go back into stock.">Damaged</SubmitButton>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card title="Checked returns" pad={false} className="lg:col-span-3">
          {history.length === 0 ? <Empty>No returns checked yet.</Empty> : (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>Checked</th><th>Order</th><th>Article</th><th className="num">Qty</th><th>Result</th></tr></thead>
                <tbody>{history.map((r) => (
                  <tr key={r.id}>
                    <td className="text-slate-500">{r.inspectedAt ? fmtDate(r.inspectedAt) : "—"}</td>
                    <td><ChannelBadge code={r.channel.code} name={r.channel.name} /> <Link href={`/channels/orders/${r.orderLine.orderId}`} className="link font-mono text-xs">{r.orderLine.order.platformOrderId}</Link></td>
                    <td>{r.orderLine.channelSku?.article.articleNo ?? <span className="font-mono text-xs">{r.orderLine.platformSku}</span>}</td>
                    <td className="num">{r.qty}</td>
                    <td><Badge value={r.status} />{r.restockedRack && <span className="ml-1 text-xs text-slate-500">to {r.restockedRack.rackNo}</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrap>
          )}
        </Card>
        <Card title="Returns by article" pad={false} className="lg:col-span-2">
          {articleRows.length === 0 ? <Empty>No returns yet.</Empty> : (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>Article</th><th className="num">Units</th><th>Top reason</th></tr></thead>
                <tbody>{articleRows.map((a) => {
                  const top = [...a.reasons.entries()].sort((x, y) => y[1] - x[1])[0];
                  return (
                    <tr key={a.name}>
                      <td>{a.id ? <Link href={`/articles/${a.id}`} className="link">{a.name}</Link> : a.name}{a.damaged > 0 && <div className="text-xs text-rose-600">{a.damaged} damaged</div>}</td>
                      <td className="num">{a.count}</td>
                      <td className="text-xs text-slate-600">{top?.[0]}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </TableWrap>
          )}
        </Card>
      </div>
    </>
  );
}
