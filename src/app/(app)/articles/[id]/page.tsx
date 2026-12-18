import Link from "next/link";
import { RollTable } from "@/components/RollTable";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { stockByArticleRack } from "@/lib/services/stock";
import { d, num, sum } from "@/lib/decimal";
import { fmtDateTime, fmtINR, fmtM, label } from "@/lib/format";
import { adjustAction, toggleArticle, transferAction } from "@/app/actions/inventory";
import { Alert, Badge, Card, ChannelBadge, Empty, Field, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

const REF_LINK: Record<string, (id: number) => string> = {
  invoice: (id) => `/invoices/${id}`,
};

export default async function ArticlePage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const user = await requireUser();
  const id = Number((await params).id);
  const sp = await searchParams;
  const article = await prisma.article.findUnique({
    where: { id },
    include: {
      materialType: true,
      channelSkus: { include: { channel: true } },
      queries: { orderBy: { openedAt: "desc" }, take: 10 },
    },
  });
  if (!article) notFound();
  const [stock, racks, movements, rolls] = await Promise.all([
    stockByArticleRack({ articleId: id }),
    prisma.rack.findMany({ orderBy: { rackNo: "asc" } }),
    prisma.stockMovement.findMany({ where: { articleId: id }, orderBy: { at: "desc" }, take: 50, include: { rack: true, user: true } }),
    prisma.roll.findMany({ where: { articleId: id, status: { in: ["IN_STOCK", "CUT"] } }, include: { rack: true, article: true, supplier: true }, orderBy: [{ lotNo: "asc" }, { rollNo: "asc" }], take: 200 }),
  ]);
  const rackById = new Map(racks.map((r) => [r.id, r]));
  const total = sum(stock, (s) => s.meters);
  const lineOrders = await prisma.channelOrderLine.findMany({
    where: { id: { in: movements.filter((m) => m.refType === "channel_order_line").map((m) => m.refId!) } }, select: { id: true, orderId: true },
  });
  const orderOfLine = new Map(lineOrders.map((l) => [l.id, l.orderId]));
  const back = `/articles/${id}`;

  return (
    <>
      <PageHeader
        title={`${article.articleNo} · ${article.name}`}
        subtitle={<>{article.materialType.name}{article.blend ? ` (${article.blend})` : ""}{article.supplierCode && article.supplierCode !== article.articleNo ? ` · mill ref ${article.supplierCode}` : ""}{article.colour ? ` · ${article.colour}` : ""}{article.widthIn ? ` · ${num(article.widthIn)}″ wide` : ""} · HSN {article.hsnCode} · GST {num(article.gstRate)}%{!article.active && " · hidden"}</>}
        actions={<>
          <Link href={`/articles/${id}/edit`} className="btn">Edit</Link>
          {user.role === "OWNER" && (
            <form action={toggleArticle}><input type="hidden" name="id" value={id} /><button className="btn">{article.active ? "Hide" : "Unhide"}</button></form>
          )}
        </>}
      />
      <Alert error={sp.error} notice={sp.notice} />
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="card card-pad"><div className="label">In stock</div><div className={`text-2xl font-semibold ${total.lte(article.minStockM) ? "text-amber-600" : ""}`}>{fmtM(total)}</div><div className="text-xs text-slate-500">minimum {fmtM(article.minStockM)}</div></div>
        <div className="card card-pad"><div className="label">Sale rate</div><div className="text-2xl font-semibold">{fmtINR(article.ratePerM)}</div><div className="text-xs text-slate-500">per meter</div></div>
        <div className="card card-pad"><div className="label">Purchase rate</div><div className="text-2xl font-semibold">{article.purchaseRatePerM ? fmtINR(article.purchaseRatePerM) : "—"}</div><div className="text-xs text-slate-500">per meter</div></div>
        <div className="card card-pad"><div className="label">Stock value</div><div className="text-2xl font-semibold">{fmtINR(total.times(d(article.purchaseRatePerM ?? article.ratePerM)))}</div><div className="text-xs text-slate-500">at {article.purchaseRatePerM ? "purchase" : "sale"} rate</div></div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Meters per rack" pad={false} className="lg:col-span-1">
          {stock.length === 0 ? <Empty>No stock on any rack.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Rack</th><th>Location</th><th className="num">Meters</th></tr></thead>
              <tbody>
                {stock.sort((a, b) => num(b.meters) - num(a.meters)).map((s) => (
                  <tr key={s.rackId}>
                    <td><Link href={`/racks/${s.rackId}`} className="link">{rackById.get(s.rackId)?.rackNo}</Link></td>
                    <td className="text-slate-500">{rackById.get(s.rackId)?.location}</td>
                    <td className={`num font-medium ${num(s.meters) < 0 ? "text-rose-600" : ""}`}>{fmtM(s.meters)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Move between racks">
          <form action={transferAction} className="space-y-3">
            <input type="hidden" name="articleId" value={id} /><input type="hidden" name="back" value={back} />
            <div className="grid grid-cols-2 gap-3">
              <Field label="From">
                <select name="fromRackId" required className="input">
                  {stock.filter((s) => num(s.meters) > 0).map((s) => <option key={s.rackId} value={s.rackId}>{rackById.get(s.rackId)?.rackNo} · {num(s.meters)} m</option>)}
                </select>
              </Field>
              <Field label="To">
                <select name="toRackId" required className="input">
                  {racks.map((r) => <option key={r.id} value={r.id}>{r.rackNo}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Meters"><input name="meters" required inputMode="decimal" className="input" /></Field>
              <Field label="Lot no."><input name="lotNo" className="input" /></Field>
            </div>
            <SubmitButton className="btn btn-primary w-full">Move stock</SubmitButton>
          </form>
        </Card>

        {user.role === "OWNER" ? (
          <Card title="Correct stock">
            <form action={adjustAction} className="space-y-3">
              <input type="hidden" name="articleId" value={id} /><input type="hidden" name="back" value={back} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Rack">
                  <select name="rackId" required className="input">{racks.map((r) => <option key={r.id} value={r.id}>{r.rackNo}</option>)}</select>
                </Field>
                <Field label="Kind">
                  <select name="kind" className="input"><option value="ADJUSTMENT">Count correction (+/−)</option><option value="DAMAGE">Write off damaged</option></select>
                </Field>
              </div>
              <Field label="Meters" hint="Use a minus sign to reduce, e.g. -2.5"><input name="meters" required inputMode="decimal" className="input" /></Field>
              <Field label="Reason"><input name="note" className="input" placeholder="Physical count on 1 Dec" /></Field>
              <SubmitButton className="btn w-full">Save correction</SubmitButton>
            </form>
          </Card>
        ) : (
          <Card title="Correct stock"><p className="text-sm text-slate-500">Only the owner can correct stock counts or write off damaged cloth.</p></Card>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Marketplace listings" pad={false} actions={<Link href={`/channels/skus?articleId=${id}`} className="link text-sm">Map a SKU</Link>}>
          {article.channelSkus.length === 0 ? <Empty>Not listed on any marketplace yet.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Channel</th><th>SKU</th><th className="num">m / unit</th></tr></thead>
              <tbody>{article.channelSkus.map((s) => (
                <tr key={s.id}><td><ChannelBadge code={s.channel.code} name={s.channel.name} /></td><td className="font-mono text-xs">{s.platformSku}</td><td className="num">{num(s.metersPerUnit)}</td></tr>
              ))}</tbody>
            </table>
          )}
        </Card>
        <Card title="Customer queries about this article" pad={false} actions={<Link href={`/queries/new?articleId=${id}`} className="link text-sm">Log a query</Link>}>
          {article.queries.length === 0 ? <Empty>No queries yet.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Query</th><th>Category</th><th>Status</th></tr></thead>
              <tbody>{article.queries.map((q) => (
                <tr key={q.id}><td><Link href={`/queries/${q.id}`} className="link">{q.subject}</Link></td><td>{label(q.category)}</td><td><Badge value={q.status} /></td></tr>
              ))}</tbody>
            </table>
          )}
        </Card>
      </div>

      <Card title={`Rolls in stock (${rolls.length})`} pad={false} className="mt-6" actions={<Link href={`/rolls?q=${encodeURIComponent(article.articleNo)}&status=ALL`} className="link text-sm">All rolls</Link>}>
        <RollTable rolls={rolls} racks={racks} back={back} hide={["article"]} />
      </Card>

      <Card title="Stock movement history" pad={false} className="mt-6">
        <TableWrap>
          <table className="tbl">
            <thead><tr><th>When</th><th>Type</th><th>Rack</th><th>Lot</th><th>Reference</th><th>By</th><th className="num">Meters</th></tr></thead>
            <tbody>
              {movements.map((m) => {
                const href = m.refType === "invoice" && m.refId ? REF_LINK.invoice(m.refId)
                  : m.refType === "channel_order_line" && m.refId && orderOfLine.get(m.refId) ? `/channels/orders/${orderOfLine.get(m.refId)}`
                  : m.refType === "return" ? "/returns" : null;
                return (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap text-slate-500">{fmtDateTime(m.at)}</td>
                    <td><Badge value={m.type} text={label(m.type)} /></td>
                    <td>{m.rack.rackNo}</td>
                    <td className="text-slate-500">{m.lotNo ?? ""}</td>
                    <td>{href ? <Link href={href} className="link">{m.note ?? (m.refType === "invoice" ? "Bill" : "Open")}</Link> : <span className="text-slate-500">{m.note ?? ""}</span>}</td>
                    <td className="text-slate-500">{m.user?.name ?? ""}</td>
                    <td className={`num font-medium ${num(m.meters) < 0 ? "text-rose-600" : "text-emerald-700"}`}>{num(m.meters) > 0 ? "+" : ""}{fmtM(m.meters)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      </Card>
    </>
  );
}
