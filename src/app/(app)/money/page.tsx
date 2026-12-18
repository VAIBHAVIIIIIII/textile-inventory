import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { periodRange } from "@/lib/dates";
import { num } from "@/lib/decimal";
import { fmtDate, fmtINR, fmtINR0, fmtM, toInputDate } from "@/lib/format";
import { cashBook, dues, monthlyFlow, profitAndLoss } from "@/lib/services/money";
import { deleteCashEntry } from "@/app/actions/money";
import { Alert, Card, Empty, PageHeader, TableWrap } from "@/components/ui";

export const metadata = { title: "Money" };

const PERIODS = [
  { key: "month", label: "This month" },
  { key: "last", label: "Last month" },
  { key: "fy", label: "This financial year" },
];

export default async function Money({ searchParams }: {
  searchParams: Promise<{ period?: string; from?: string; to?: string; error?: string; notice?: string }>;
}) {
  await requireOwner();
  const sp = await searchParams;
  const { key, start, end } = periodRange(sp.period, sp.from, sp.to);
  const [pnl, book, flow, owed] = await Promise.all([profitAndLoss(start, end), cashBook(start, end), monthlyFlow(6), dues()]);
  const lastDay = new Date(end.getTime() - 1);
  const qs = key === "custom" ? `period=custom&from=${toInputDate(start)}&to=${toInputDate(lastDay)}` : `period=${key}`;
  const exportRange = `from=${toInputDate(start)}&to=${toInputDate(lastDay)}`;
  const flowMax = Math.max(1, ...flow.flatMap((f) => [num(f.in), num(f.out)]));
  const profit = num(pnl.netProfit);

  const statement: { label: string; value: number; tone?: "in" | "out" | "sum"; sub?: string }[] = [
    { label: "Shop and wholesale sales", value: num(pnl.counterSales), tone: "in" },
    { label: "Marketplace sales", value: num(pnl.onlineSales), tone: "in", sub: "Amazon, Flipkart and Meesho, without GST" },
    { label: "Cost of cloth sold", value: -num(pnl.costOfCloth), tone: "out", sub: `${fmtM(pnl.metersSold)} at average purchase cost` },
    { label: "Gross profit", value: num(pnl.grossProfit), tone: "sum" },
    ...(num(pnl.otherIncome) ? [{ label: "Other income", value: num(pnl.otherIncome), tone: "in" as const }] : []),
    ...pnl.expenses.map((e) => ({ label: e.category, value: -num(e.amount), tone: "out" as const })),
    ...(num(pnl.writeOffs) ? [{ label: "Damaged cloth written off", value: -num(pnl.writeOffs), tone: "out" as const }] : []),
  ];
  const stMax = Math.max(1, ...statement.map((s) => Math.abs(s.value)));

  return (
    <>
      <PageHeader title="Money" subtitle="Profit and loss, money in and out, and who owes whom"
        actions={<>
          <Link href="/money/new?dir=OUT" className="btn btn-primary">Add expense</Link>
          <Link href="/money/new?dir=IN" className="btn">Add money in</Link>
        </>} />
      <Alert error={sp.error} notice={sp.notice} />

      <div className="mb-5 flex flex-wrap items-end gap-2">
        {PERIODS.map((p) => (
          <Link key={p.key} href={`/money?period=${p.key}`} className={`btn btn-sm ${key === p.key ? "btn-active" : ""}`}>{p.label}</Link>
        ))}
        <form className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="period" value="custom" />
          <input type="date" name="from" aria-label="From" defaultValue={toInputDate(start)} className="input w-auto py-1 text-xs" />
          <input type="date" name="to" aria-label="To" defaultValue={toInputDate(lastDay)} className="input w-auto py-1 text-xs" />
          <button className="btn btn-sm">Show</button>
        </form>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="money-tile money-in">
          <div className="label">Money in</div>
          <div className="money-big">{fmtINR0(book.moneyIn)}</div>
          <div className="text-xs opacity-80">Payments received and other money in</div>
        </div>
        <div className="money-tile money-out">
          <div className="label">Money out</div>
          <div className="money-big">{fmtINR0(book.moneyOut)}</div>
          <div className="text-xs opacity-80">Paid to suppliers and expenses</div>
        </div>
        <div className={`money-tile ${profit >= 0 ? "money-profit" : "money-loss"}`}>
          <div className="label">{profit >= 0 ? "Net profit" : "Net loss"}</div>
          <div className="money-big">{fmtINR0(Math.abs(profit))}</div>
          <div className="text-xs opacity-80">{pnl.margin === null ? "No sales in this period" : `${pnl.margin}% of sales`}</div>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card title="Profit and loss" className="lg:col-span-3" actions={<a href={`/api/export/pnl?${exportRange}`} className="link text-sm">Download CSV</a>}>
          <div className="space-y-2.5">
            {statement.map((s, i) => (
              <div key={i} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 text-sm ${s.tone === "sum" ? "border-t border-slate-200 pt-2.5 font-semibold" : ""}`}>
                <div>
                  <div>{s.label}</div>
                  {s.sub && <div className="text-xs text-slate-500">{s.sub}</div>}
                  {s.tone !== "sum" && (
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                      <div className={`h-1.5 rounded-full ${s.tone === "in" ? "bg-brand-500" : "bg-accent-400"}`} style={{ width: `${Math.max(2, (Math.abs(s.value) / stMax) * 100)}%` }} />
                    </div>
                  )}
                </div>
                <div className={`num ${s.value < 0 ? "text-slate-600" : ""}`}>{s.value < 0 ? `− ${fmtINR(-s.value)}` : fmtINR(s.value)}</div>
              </div>
            ))}
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-t-2 border-slate-300 pt-3 text-base font-bold">
              <div>{profit >= 0 ? "Net profit" : "Net loss"}</div>
              <div className={`num ${profit >= 0 ? "text-brand-700" : "text-rose-600"}`}>{fmtINR(Math.abs(profit))}</div>
            </div>
            <p className="pt-1 text-xs text-slate-500">All figures are without GST. Cloth is costed at each article&apos;s average purchase rate, freight included.</p>
          </div>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card title="Money in and out, last 6 months">
            <div className="flex h-40 items-end gap-2">
              {flow.map((f) => (
                <div key={f.label} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-32 w-full items-end justify-center gap-1">
                    <div className="w-1/3 rounded-t bg-brand-500" style={{ height: `${(num(f.in) / flowMax) * 100}%` }} title={`In ${fmtINR0(f.in)}`} />
                    <div className="w-1/3 rounded-t bg-accent-400" style={{ height: `${(num(f.out) / flowMax) * 100}%` }} title={`Out ${fmtINR0(f.out)}`} />
                  </div>
                  <div className="text-xs text-slate-500">{f.label}</div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex gap-4 text-xs text-slate-600">
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-brand-500" />Money in</span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-accent-400" />Money out</span>
            </div>
          </Card>

          <Card title="Who owes whom" actions={<Link href="/parties" className="link text-sm">All parties</Link>}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="label">Customers owe you</div>
                <div className="text-xl font-semibold tabular-nums text-brand-700">{fmtINR0(owed.totalCollect)}</div>
                <ul className="mt-2 space-y-1 text-xs">
                  {owed.toCollect.slice(0, 4).map((p) => (
                    <li key={p.id} className="flex justify-between gap-2"><Link href={`/parties/${p.id}`} className="link truncate">{p.name}</Link><span className="tabular-nums">{fmtINR0(p.amount)}</span></li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="label">You owe suppliers</div>
                <div className="text-xl font-semibold tabular-nums text-accent-700">{fmtINR0(owed.totalPay)}</div>
                <ul className="mt-2 space-y-1 text-xs">
                  {owed.toPay.slice(0, 4).map((p) => (
                    <li key={p.id} className="flex justify-between gap-2"><Link href={`/parties/${p.id}`} className="link truncate">{p.name}</Link><span className="tabular-nums">{fmtINR0(p.amount)}</span></li>
                  ))}
                </ul>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card title="Cash, UPI and bank" className="mt-6" pad={false}>
        <TableWrap>
          <table className="tbl">
            <thead><tr><th>Mode</th><th className="num">At start</th><th className="num">In</th><th className="num">Out</th><th className="num">At end</th></tr></thead>
            <tbody>
              {book.byMode.map((r) => (
                <tr key={r.mode}>
                  <td className="font-medium">{r.mode}</td>
                  <td className="num text-slate-500">{fmtINR0(r.opening)}</td>
                  <td className="num text-brand-700">{fmtINR0(r.in)}</td>
                  <td className="num">{fmtINR0(r.out)}</td>
                  <td className="num font-semibold">{fmtINR0(r.closing)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
        <p className="px-4 pb-3 pt-2 text-xs text-slate-500 sm:px-5">Counted from every payment and money entry in the app. Add your opening cash and bank balance once as &ldquo;Owner capital&rdquo; to make these match your books.</p>
      </Card>

      <Card title={`Cash book · ${fmtDate(start)} to ${fmtDate(lastDay)}`} className="mt-6" pad={false}
        actions={<a href={`/api/export/cashbook?${exportRange}`} className="link text-sm">Download CSV</a>}>
        {book.lines.length === 0 ? <Empty>No money in or out in this period.</Empty> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>Date</th><th>What</th><th>Who</th><th>Mode</th><th className="num">In</th><th className="num">Out</th><th /></tr></thead>
              <tbody>
                {book.lines.slice(0, 100).map((l) => (
                  <tr key={l.key}>
                    <td className="whitespace-nowrap text-slate-500">{fmtDate(l.date)}</td>
                    <td>{l.what}{l.reference && <div className="text-xs text-slate-500">{l.reference}</div>}</td>
                    <td>{l.href ? <Link href={l.href} className="link">{l.who}</Link> : (l.who ?? <span className="text-slate-400">·</span>)}</td>
                    <td>{l.mode}</td>
                    <td className="num text-brand-700">{l.direction === "IN" ? fmtINR(l.amount) : ""}</td>
                    <td className="num">{l.direction === "OUT" ? fmtINR(l.amount) : ""}</td>
                    <td className="text-right">
                      {l.entryId && (
                        <form action={deleteCashEntry}>
                          <input type="hidden" name="id" value={l.entryId} />
                          <input type="hidden" name="back" value={qs} />
                          <button className="text-xs text-slate-400 hover:text-rose-600" aria-label={`Remove ${l.what} entry`}>Remove</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        )}
        {book.lines.length > 100 && <p className="px-5 py-3 text-xs text-slate-500">Showing the latest 100. The CSV has all {book.lines.length}.</p>}
      </Card>
    </>
  );
}
