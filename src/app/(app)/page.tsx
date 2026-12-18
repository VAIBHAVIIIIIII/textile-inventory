import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { stockByArticle } from "@/lib/services/stock";
import { d, num, sum } from "@/lib/decimal";
import { fmtINR0, fmtM, fmtDateTime, label } from "@/lib/format";
import { istStartOfDay, istStartOfMonth, periodRange } from "@/lib/dates";
import { cashBook, profitAndLoss } from "@/lib/services/money";
import { Alert, Badge, Bar, Card, ChannelBadge, Empty, PageHeader, Stat, TableWrap } from "@/components/ui";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const owner = user.role === "OWNER";
  const today = istStartOfDay();
  const month = istStartOfMonth();

  const [articles, stock, todaySales, monthSales, channelLines, toInspect, openQueries, unmapped, recent, negatives] = await Promise.all([
    prisma.article.findMany({ where: { active: true }, include: { materialType: true } }),
    stockByArticle(),
    prisma.invoice.findMany({ where: { kind: "SALE", date: { gte: today } }, include: { lines: true } }),
    prisma.invoice.findMany({ where: { kind: "SALE", date: { gte: month } }, include: { lines: true } }),
    prisma.channelOrderLine.findMany({
      where: { order: { orderedAt: { gte: month }, status: { not: "CANCELLED" } } },
      include: { order: { include: { channel: true } } },
    }),
    prisma.return.count({ where: { status: "TO_INSPECT" } }),
    prisma.query.count({ where: { status: { not: "CLOSED" } } }),
    prisma.channelOrderLine.findMany({ where: { channelSkuId: null, order: { status: { not: "CANCELLED" } } }, distinct: ["platformSku"], select: { platformSku: true } }),
    prisma.stockMovement.findMany({ orderBy: { at: "desc" }, take: 8, include: { article: true, rack: true, user: true } }),
    prisma.stockMovement.groupBy({ by: ["articleId", "rackId"], _sum: { meters: true }, having: { meters: { _sum: { lt: 0 } } } }),
  ]);

  const monthRange = periodRange("month");
  const [pnl, book] = owner ? await Promise.all([profitAndLoss(monthRange.start, monthRange.end), cashBook(monthRange.start, monthRange.end)]) : [null, null];
  const totalMeters = sum([...stock.values()], (v) => v);
  const low = articles
    .map((a) => ({ a, onHand: stock.get(a.id) ?? d(0) }))
    .filter((x) => x.onHand.lte(x.a.minStockM))
    .sort((x, y) => num(x.onHand) - num(y.onHand));
  const byMaterial = new Map<string, number>();
  for (const a of articles) byMaterial.set(a.materialType.name, (byMaterial.get(a.materialType.name) ?? 0) + num(stock.get(a.id)));
  const materials = [...byMaterial.entries()].sort((x, y) => y[1] - x[1]);
  const maxMat = Math.max(1, ...materials.map((m) => m[1]));

  const channels: Record<string, { name: string; code: string; meters: number; amount: number; orders: Set<number> }> = {
    SHOP: { name: "Shop counter & wholesale", code: "SHOP", meters: 0, amount: 0, orders: new Set() },
  };
  for (const inv of monthSales) {
    channels.SHOP.amount += num(inv.total);
    channels.SHOP.meters += num(sum(inv.lines, (l) => l.meters));
    channels.SHOP.orders.add(inv.id);
  }
  for (const l of channelLines) {
    const c = (channels[l.order.channel.code] ??= { name: l.order.channel.name, code: l.order.channel.code, meters: 0, amount: 0, orders: new Set() });
    c.amount += num(l.price);
    c.meters += num(l.meters);
    c.orders.add(l.orderId);
  }
  const chRows = Object.values(channels);
  const maxCh = Math.max(1, ...chRows.map((c) => (owner ? c.amount : c.meters)));
  const todayTotal = sum(todaySales, (i) => i.total);
  const todayMeters = sum(todaySales.flatMap((i) => i.lines), (l) => l.meters);

  return (
    <>
      <section className="dashboard-banner mb-5">
      <p className="dashboard-kicker">The workshop / Overview</p>
      <PageHeader
        title={`Good ${new Date(Date.now() + 330 * 60000).getUTCHours() < 12 ? "morning" : "day"}, ${user.name.split(" ")[0]}`}
        subtitle="Stock, sales and online orders at a glance"
        actions={<>
          <Link href="/sales/new" className="btn btn-primary">New sale</Link>
          <Link href="/purchases/new" className="btn">New purchase</Link>
          <Link href="/channels/import" className="btn">Import report</Link>
        </>}
      />
      </section>
      {sp.denied && <Alert error="That page is for the owner's login only." />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Cloth in stock" value={fmtM(totalMeters)} hint={`${articles.length} active articles`} href="/reports?tab=stock" />
        <Stat label="Sales today" value={owner ? fmtINR0(todayTotal) : fmtM(todayMeters)} hint={`${todaySales.length} bills · ${fmtM(todayMeters)}`} href="/sales" />
        <Stat label="Low stock" value={low.length} tone={low.length ? "warn" : "good"} hint="at or below minimum" href="/articles?filter=low" />
        <Stat label="Returns to check" value={toInspect} tone={toInspect ? "warn" : "good"} hint="from marketplaces" href="/returns" />
        <Stat label="Open queries" value={openQueries} tone={openQueries ? "danger" : "good"} hint="open or waiting" href="/queries" />
      </div>

      {pnl && book && (
        <Link href="/money" className="mt-4 grid gap-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200 transition hover:ring-brand-200 sm:grid-cols-[auto_1fr_1fr_1fr] sm:items-center sm:p-5">
          <div className="font-display text-lg font-bold text-slate-900">This month&apos;s money</div>
          <div className="money-tile money-in py-2.5"><div className="text-xs font-bold">Money in</div><div className="font-display text-xl font-bold tabular-nums">{fmtINR0(book.moneyIn)}</div></div>
          <div className="money-tile money-out py-2.5"><div className="text-xs font-bold">Money out</div><div className="font-display text-xl font-bold tabular-nums">{fmtINR0(book.moneyOut)}</div></div>
          <div className={`money-tile py-2.5 ${pnl.netProfit.gte(0) ? "money-profit" : "money-loss"}`}><div className="text-xs font-bold">{pnl.netProfit.gte(0) ? "Net profit so far" : "Net loss so far"}</div><div className="font-display text-xl font-bold tabular-nums">{fmtINR0(pnl.netProfit.abs())}</div></div>
        </Link>
      )}

      {(unmapped.length > 0 || negatives.length > 0) && (
        <div className="mt-4 space-y-2">
          {unmapped.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              {unmapped.length} marketplace SKU{unmapped.length > 1 ? "s" : ""} ({unmapped.slice(0, 3).map((u) => u.platformSku).join(", ")})
              {" "}aren&apos;t linked to an article, so their orders haven&apos;t taken stock yet.{" "}
              <Link href="/channels/skus" className="font-semibold underline">Map them</Link>
            </div>
          )}
          {negatives.length > 0 && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {negatives.length} rack{negatives.length > 1 ? "s show" : " shows"} less than zero meters for an article. An online order took more than was recorded.
              {" "}<Link href="/reports?tab=stock" className="font-semibold underline">Check stock</Link>
            </div>
          )}
        </div>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Sales by channel this month" className="lg:col-span-2">
          <div className="space-y-3">
            {chRows.map((c) => (
              <div key={c.code} className="grid grid-cols-[minmax(0,1fr)_minmax(20px,.7fr)_auto] items-center gap-3 text-sm sm:grid-cols-[200px_1fr_auto]">
                <div>{c.code === "SHOP" ? <span className="font-medium">{c.name}</span> : <ChannelBadge code={c.code} name={c.name} />}</div>
                <Bar value={owner ? c.amount : c.meters} max={maxCh} />
                <div className="min-w-0 text-right tabular-nums sm:w-40">
                  {owner && <span className="font-semibold">{fmtINR0(c.amount)}</span>}
                  <span className="block text-xs text-slate-500 sm:ml-2 sm:inline">{fmtM(c.meters)} · {c.orders.size} {c.code === "SHOP" ? "bills" : "orders"}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Stock by material">
          <div className="space-y-2.5">
            {materials.map(([name, m]) => (
              <div key={name} className="text-sm">
                <div className="flex justify-between"><span>{name}</span><span className="tabular-nums text-slate-600">{fmtM(m)}</span></div>
                <Bar value={m} max={maxMat} tone="bg-brand-600/70" />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Low stock" pad={false} actions={<Link href="/purchases/new" className="link text-sm">Buy more</Link>}>
          {low.length === 0 ? <Empty>Every article is above its minimum.</Empty> : (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>Article</th><th>Material</th><th className="num">On hand</th><th className="num">Minimum</th></tr></thead>
                <tbody>
                  {low.slice(0, 8).map(({ a, onHand }) => (
                    <tr key={a.id}>
                      <td><Link href={`/articles/${a.id}`} className="link">{a.articleNo}</Link> <span className="text-slate-500">{a.name}</span></td>
                      <td>{a.materialType.name}</td>
                      <td className="num font-medium text-amber-700">{fmtM(onHand)}</td>
                      <td className="num text-slate-500">{fmtM(a.minStockM)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>
        <Card title="Latest stock movements" pad={false}>
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>When</th><th>Article</th><th>Rack</th><th>Type</th><th className="num">Meters</th></tr></thead>
              <tbody>
                {recent.map((m) => (
                  <tr key={m.id}>
                    <td className="whitespace-nowrap text-slate-500">{fmtDateTime(m.at)}</td>
                    <td><Link href={`/articles/${m.articleId}`} className="link">{m.article.articleNo}</Link></td>
                    <td>{m.rack.rackNo}</td>
                    <td><Badge value={m.type} text={label(m.type)} /></td>
                    <td className={`num font-medium ${num(m.meters) < 0 ? "text-rose-600" : "text-emerald-700"}`}>
                      {num(m.meters) > 0 ? "+" : ""}{fmtM(m.meters)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </Card>
      </div>
    </>
  );
}
