import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate, fmtDateTime, fmtINR, fmtM, label } from "@/lib/format";
import { setOrderStatus } from "@/app/actions/channels";
import { Alert, Badge, Card, ChannelBadge, Empty, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default async function OrderPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const order = await prisma.channelOrder.findUnique({
    where: { id: Number(id) || 0 },
    include: {
      channel: true, importBatch: true,
      lines: { include: { channelSku: { include: { article: true } }, returns: { include: { restockedRack: true } } } },
      queries: { orderBy: { openedAt: "desc" } },
    },
  });
  if (!order) notFound();
  const movements = await prisma.stockMovement.findMany({
    where: { refType: "channel_order_line", refId: { in: order.lines.map((l) => l.id) } },
    include: { article: true, rack: true }, orderBy: { at: "asc" },
  });
  const returns = order.lines.flatMap((l) => l.returns.map((r) => ({ ...r, line: l })));

  return (
    <>
      <PageHeader title={`Order ${order.platformOrderId}`}
        subtitle={<span className="inline-flex items-center gap-2"><ChannelBadge code={order.channel.code} name={order.channel.name} /> ordered {fmtDate(order.orderedAt)} · <Badge value={order.status} /></span>}
        actions={<Link href={`/queries/new?orderRef=${encodeURIComponent(order.platformOrderId)}`} className="btn">Log a customer query</Link>} />
      <Alert error={sp.error} notice={sp.notice} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Items" pad={false}>
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>SKU</th><th>Article</th><th className="num">Qty</th><th className="num">Meters</th>{user.role === "OWNER" && <th className="num">Price</th>}<th>Stock</th></tr></thead>
                <tbody>{order.lines.map((l) => (
                  <tr key={l.id}>
                    <td><div className="font-mono text-xs">{l.platformSku}</div>{l.productTitle && <div className="text-xs text-slate-500">{l.productTitle}</div>}</td>
                    <td>{l.channelSku
                      ? <Link href={`/articles/${l.channelSku.articleId}`} className="link">{l.channelSku.article.articleNo} {l.channelSku.article.name}</Link>
                      : <Link href={`/channels/skus?channelId=${order.channelId}&sku=${encodeURIComponent(l.platformSku)}`} className="badge bg-amber-50 text-amber-700">Map this SKU</Link>}</td>
                    <td className="num">{l.qty}</td>
                    <td className="num">{l.meters ? fmtM(l.meters) : "—"}</td>
                    {user.role === "OWNER" && <td className="num">{fmtINR(l.price)}</td>}
                    <td className="text-xs">{l.stockDeducted ? <span className="text-emerald-700">Taken off rack</span> : order.status === "CANCELLED" ? "Not taken (cancelled)" : <span className="text-amber-700">Waiting for SKU mapping</span>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </TableWrap>
          </Card>

          <Card title="Returns" pad={false}>
            {returns.length === 0 ? <Empty>No returns on this order.</Empty> : (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>Return ID</th><th>SKU</th><th>Type</th><th>Reason</th><th className="num">Qty</th><th>Status</th></tr></thead>
                  <tbody>{returns.map((r) => (
                    <tr key={r.id}>
                      <td className="font-mono text-xs">{r.platformReturnId.includes(":") ? "From order status" : r.platformReturnId}</td>
                      <td className="font-mono text-xs">{r.line.platformSku}</td>
                      <td>{r.kind === "COURIER_RTO" ? "Courier return (RTO)" : "Customer return"}</td>
                      <td>{r.reason ?? "—"}</td>
                      <td className="num">{r.qty}</td>
                      <td><Badge value={r.status} />{r.restockedRack && <span className="ml-1 text-xs text-slate-500">to {r.restockedRack.rackNo}</span>}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </TableWrap>
            )}
          </Card>

          <Card title="Stock movements" pad={false}>
            {movements.length === 0 ? <Empty>No stock has moved for this order yet.</Empty> : (
              <TableWrap>
                <table className="tbl">
                  <thead><tr><th>When</th><th>Type</th><th>Article</th><th>Rack</th><th className="num">Meters</th></tr></thead>
                  <tbody>{movements.map((m) => (
                    <tr key={m.id}>
                      <td className="text-slate-500">{fmtDateTime(m.at)}</td>
                      <td>{label(m.type)}</td>
                      <td><Link href={`/articles/${m.articleId}`} className="link">{m.article.articleNo}</Link></td>
                      <td><Link href={`/racks/${m.rackId}`} className="link">{m.rack.rackNo}</Link></td>
                      <td className={`num ${Number(m.meters) < 0 ? "text-rose-600" : "text-emerald-700"}`}>{fmtM(m.meters)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </TableWrap>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Details">
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-slate-500">Ship to</dt><dd>{[order.buyerCity, order.buyerState].filter(Boolean).join(", ") || "—"}</dd>
              {user.role === "OWNER" && <><dt className="text-slate-500">Order value</dt><dd>{fmtINR(order.total)}</dd></>}
              <dt className="text-slate-500">Came from</dt><dd>{order.source === "api" ? "API sync" : order.source === "demo" ? "Demo data" : `Report: ${order.importBatch?.fileName ?? "upload"}`}</dd>
              <dt className="text-slate-500">Last updated</dt><dd>{fmtDateTime(order.updatedAt)}</dd>
            </dl>
          </Card>

          {order.status !== "RETURNED" && (
            <Card title="Change status">
              <p className="mb-3 text-xs text-slate-500">The next report import updates this too. Cancelling puts the meters back on the rack.</p>
              <form action={setOrderStatus} className="flex gap-2">
                <input type="hidden" name="orderId" value={order.id} />
                <select name="status" defaultValue={order.status} className="input">
                  {["PENDING", "SHIPPED", "DELIVERED", "CANCELLED"].map((s) => <option key={s} value={s}>{label(s)}</option>)}
                </select>
                <SubmitButton>Save</SubmitButton>
              </form>
            </Card>
          )}

          <Card title="Customer queries" pad={false}>
            {order.queries.length === 0 ? <Empty>No queries about this order.</Empty> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {order.queries.map((q) => (
                  <li key={q.id} className="px-4 py-3">
                    <Link href={`/queries/${q.id}`} className="link">{q.subject}</Link>
                    <div className="mt-1 flex gap-2 text-xs text-slate-500"><Badge value={q.status} /> {label(q.category)} · {fmtDate(q.openedAt)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {order.raw && (
            <details className="card card-pad text-xs">
              <summary className="cursor-pointer font-medium text-slate-600">Original report row</summary>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-slate-600">{JSON.stringify(order.raw, null, 2)}</pre>
            </details>
          )}
        </div>
      </div>
    </>
  );
}
