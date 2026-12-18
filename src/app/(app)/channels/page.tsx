import Link from "next/link";
import type { ChannelOrderStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { sum } from "@/lib/decimal";
import { fmtDate, fmtDateTime, fmtINR, fmtM, toInputDate } from "@/lib/format";
import { parseRange } from "@/lib/dates";
import { connectorStatus } from "@/lib/channels/api";
import { syncNow } from "@/app/actions/channels";
import { Alert, Badge, Card, ChannelBadge, Empty, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Marketplace orders" };
const STATUSES: ChannelOrderStatus[] = ["PENDING", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"];

export default async function Channels({ searchParams }: {
  searchParams: Promise<{ channel?: string; status?: string; q?: string; from?: string; to?: string; page?: string; error?: string; notice?: string }>;
}) {
  const user = await requireUser();
  const sp = await searchParams;
  const { start, end } = parseRange(sp.from, sp.to, 30);
  const q = sp.q?.trim();
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.ChannelOrderWhereInput = {
    orderedAt: { gte: start, lt: end },
    ...(sp.channel ? { channel: { code: sp.channel } } : {}),
    ...(sp.status && STATUSES.includes(sp.status as ChannelOrderStatus) ? { status: sp.status as ChannelOrderStatus } : {}),
    ...(q ? { OR: [{ platformOrderId: { contains: q, mode: "insensitive" } }, { lines: { some: { platformSku: { contains: q, mode: "insensitive" } } } }] } : {}),
  };
  const [channels, orders, count, statusCounts, imports, unmappedCount] = await Promise.all([
    prisma.channel.findMany({ orderBy: { id: "asc" }, include: { _count: { select: { orders: true, skus: true } } } }),
    prisma.channelOrder.findMany({
      where, orderBy: { orderedAt: "desc" }, take: 50, skip: (page - 1) * 50,
      include: { channel: true, lines: { include: { channelSku: { include: { article: true } } } }, _count: { select: { queries: true } } },
    }),
    prisma.channelOrder.count({ where }),
    prisma.channelOrder.groupBy({ by: ["status"], where: { ...where, status: undefined }, _count: true }),
    prisma.importBatch.findMany({ orderBy: { createdAt: "desc" }, take: 5, include: { channel: true, user: true } }),
    prisma.channelOrderLine.count({ where: { channelSkuId: null, order: { status: { not: "CANCELLED" } } } }),
  ]);
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams(Object.entries({ channel: sp.channel, status: sp.status, q, from: sp.from, to: sp.to, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `/channels?${p}`;
  };

  return (
    <>
      <PageHeader title="Marketplace orders" subtitle="Amazon, Flipkart and Meesho orders in one list. Each order line takes meters off the racks through its SKU."
        actions={<>
          <Link href="/channels/import" className="btn btn-primary">Import report</Link>
          <Link href="/channels/skus" className="btn">SKU mapping{unmappedCount ? ` (${unmappedCount} unmapped)` : ""}</Link>
        </>} />
      <Alert error={sp.error} notice={sp.notice} />

      <div className="grid gap-4 md:grid-cols-3">
        {channels.map((c) => {
          const st = connectorStatus(c.code);
          return (
            <div key={c.id} className="card card-pad">
              <div className="flex items-center justify-between">
                <ChannelBadge code={c.code} name={c.name} />
                <span className="text-xs text-slate-500">{c._count.orders} orders · {c._count.skus} SKUs</span>
              </div>
              <div className="mt-3 text-sm">
                {!st.available ? (
                  <span className="text-slate-600">No public API: orders come in by report upload.</span>
                ) : st.configured ? (
                  <span className="text-emerald-700">API connected.</span>
                ) : (
                  <span className="text-slate-600">Report upload for now. API sync turns on once the seller account owner adds the developer keys.</span>
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500">Last updated {c.lastSyncedAt ? fmtDateTime(c.lastSyncedAt) : "never"}</div>
              <div className="mt-3 flex gap-2">
                <Link href={`/channels/import?channel=${c.code}`} className="btn btn-sm">Import report</Link>
                {st.available && (
                  <form action={syncNow}>
                    <input type="hidden" name="code" value={c.code} />
                    {st.configured ? <SubmitButton className="btn btn-sm" pendingText="Syncing…">Sync now</SubmitButton>
                      : <button type="button" disabled title={`Needs ${st.missing.join(", ")}`} className="btn btn-sm">Sync now</button>}
                  </form>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <form className="mt-6 mb-3 flex flex-wrap items-end gap-2">
        <label><span className="label">Channel</span>
          <select name="channel" defaultValue={sp.channel ?? ""} className="input"><option value="">All</option>{channels.map((c) => <option key={c.id} value={c.code}>{c.name}</option>)}</select></label>
        <label><span className="label">Status</span>
          <select name="status" defaultValue={sp.status ?? ""} className="input"><option value="">Any</option>{STATUSES.map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}</select></label>
        <label><span className="label">From</span><input type="date" name="from" defaultValue={sp.from ?? toInputDate(start)} className="input" /></label>
        <label><span className="label">To</span><input type="date" name="to" defaultValue={sp.to ?? toInputDate(new Date(end.getTime() - 1))} className="input" /></label>
        <label><span className="label">Order ID or SKU</span><input name="q" defaultValue={q} className="input" /></label>
        <button className="btn">Show</button>
      </form>
      <div className="mb-3 flex flex-wrap gap-2 text-xs">
        {STATUSES.map((s) => {
          const n = statusCounts.find((x) => x.status === s)?._count ?? 0;
          return <Link key={s} href={qs({ status: sp.status === s ? undefined : s, page: undefined })}
            className={`badge border ${sp.status === s ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 bg-white text-slate-600"}`}>{s.charAt(0) + s.slice(1).toLowerCase()} · {n}</Link>;
        })}
      </div>

      <Card pad={false}>
        {orders.length === 0 ? <Empty>No orders here. <Link href="/channels/import" className="link">Import a report</Link> to bring them in.</Empty> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>Ordered</th><th>Channel</th><th>Order ID</th><th>Items</th><th>Ship to</th><th className="num">Meters</th>{user.role === "OWNER" && <th className="num">Value</th>}<th>Status</th></tr></thead>
              <tbody>
                {orders.map((o) => {
                  const unmapped = o.lines.filter((l) => !l.channelSkuId);
                  return (
                    <tr key={o.id}>
                      <td className="whitespace-nowrap">{fmtDate(o.orderedAt)}</td>
                      <td><ChannelBadge code={o.channel.code} name={o.channel.name} /></td>
                      <td><Link href={`/channels/orders/${o.id}`} className="link font-mono text-xs">{o.platformOrderId}</Link>{o._count.queries > 0 && <span className="ml-1 badge bg-rose-50 text-rose-700">{o._count.queries} query</span>}</td>
                      <td className="text-xs">
                        {o.lines.map((l) => (
                          <div key={l.id}>{l.qty} × <span className="font-mono">{l.platformSku}</span>{l.channelSku ? <span className="text-slate-500"> → {l.channelSku.article.articleNo}</span> : <span className="ml-1 badge bg-amber-50 text-amber-700">unmapped</span>}</div>
                        ))}
                      </td>
                      <td className="text-slate-500">{[o.buyerCity, o.buyerState].filter(Boolean).join(", ") || "—"}</td>
                      <td className="num">{unmapped.length === o.lines.length ? "—" : fmtM(sum(o.lines, (l) => l.meters))}</td>
                      {user.role === "OWNER" && <td className="num">{fmtINR(o.total)}</td>}
                      <td><Badge value={o.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
        {count > 50 && (
          <div className="flex items-center justify-between px-4 py-3 text-sm text-slate-600">
            <span>{(page - 1) * 50 + 1}–{Math.min(page * 50, count)} of {count}</span>
            <div className="flex gap-2">
              {page > 1 && <Link className="btn btn-sm" href={qs({ page: String(page - 1) })}>Previous</Link>}
              {page * 50 < count && <Link className="btn btn-sm" href={qs({ page: String(page + 1) })}>Next</Link>}
            </div>
          </div>
        )}
      </Card>

      <Card title="Recent imports" pad={false} className="mt-6">
        {imports.length === 0 ? <Empty>No reports imported yet.</Empty> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>When</th><th>Channel</th><th>Report</th><th>File</th><th className="num">New</th><th className="num">Updated</th><th className="num">Skipped</th><th>By</th></tr></thead>
              <tbody>{imports.map((b) => (
                <tr key={b.id}>
                  <td className="whitespace-nowrap text-slate-500">{fmtDateTime(b.createdAt)}</td>
                  <td><ChannelBadge code={b.channel.code} name={b.channel.name} /></td>
                  <td>{b.kind === "ORDERS" ? "Orders" : "Returns"}</td>
                  <td className="max-w-[220px] truncate text-xs">{b.fileName}</td>
                  <td className="num">{b.rowsCreated}</td><td className="num">{b.rowsUpdated}</td>
                  <td className={`num ${b.rowsSkipped ? "text-amber-600" : ""}`}>{b.rowsSkipped}</td>
                  <td className="text-slate-500">{b.user?.name ?? ""}</td>
                </tr>
              ))}</tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    </>
  );
}
