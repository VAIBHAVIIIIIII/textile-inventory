import Link from "next/link";
import type { InvoiceKind } from "@prisma/client";
import { prisma } from "@/lib/db";
import { d, num, sum } from "@/lib/decimal";
import { fmtDate, fmtINR, fmtM, toInputDate } from "@/lib/format";
import { parseRange } from "@/lib/dates";
import { Alert, Card, Empty, PageHeader, TableWrap } from "./ui";

export async function InvoiceList({ kind, sp }: { kind: InvoiceKind; sp: { from?: string; to?: string; q?: string; notice?: string } }) {
  const { start, end } = parseRange(sp.from, sp.to, 30);
  const q = sp.q?.trim();
  const invoices = await prisma.invoice.findMany({
    where: {
      kind, date: { gte: start, lt: end },
      ...(q ? { OR: [{ invoiceNo: { contains: q, mode: "insensitive" } }, { party: { name: { contains: q, mode: "insensitive" } } }] } : {}),
    },
    include: { party: true, lines: true, payments: true },
    orderBy: { date: "desc" },
  });
  const total = sum(invoices, (i) => i.total);
  const meters = sum(invoices.flatMap((i) => i.lines), (l) => l.meters);
  const isSale = kind === "SALE";
  return (
    <>
      <PageHeader
        title={isSale ? "Sales" : "Purchases"}
        subtitle={`${invoices.length} ${isSale ? "bills" : "supplier bills"} · ${fmtM(meters)} · ${fmtINR(total)}`}
        actions={<>{!isSale && <Link href="/purchases/packing-list" className="btn">Import packing list</Link>}<Link href={isSale ? "/sales/new" : "/purchases/new"} className="btn btn-primary">{isSale ? "New sale" : "New purchase"}</Link></>}
      />
      <Alert notice={sp.notice} />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <label><span className="label">From</span><input type="date" name="from" defaultValue={sp.from ?? toInputDate(start)} className="input" /></label>
        <label><span className="label">To</span><input type="date" name="to" defaultValue={sp.to ?? toInputDate(new Date(end.getTime() - 1))} className="input" /></label>
        <label><span className="label">Search</span><input name="q" defaultValue={q} placeholder={isSale ? "Bill no. or customer" : "Bill no. or supplier"} className="input" /></label>
        <button className="btn">Show</button>
      </form>
      <Card pad={false}>
        {invoices.length === 0 ? <Empty>No bills in these dates.</Empty> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>Date</th><th>Bill no.</th><th>{isSale ? "Customer" : "Supplier"}</th><th className="num">Meters</th><th className="num">Total</th><th className="num">Paid</th><th className="num">Due</th></tr></thead>
              <tbody>
                {invoices.map((inv) => {
                  const paid = sum(inv.payments, (p) => p.amount);
                  const due = d(inv.total).minus(paid);
                  return (
                    <tr key={inv.id}>
                      <td className="whitespace-nowrap">{fmtDate(inv.date)}</td>
                      <td><Link href={`/invoices/${inv.id}`} className="link">{inv.invoiceNo}</Link></td>
                      <td><Link href={`/parties/${inv.partyId}`} className="hover:underline">{inv.party.name}</Link></td>
                      <td className="num">{fmtM(sum(inv.lines, (l) => l.meters))}</td>
                      <td className="num font-medium">{fmtINR(inv.total)}</td>
                      <td className="num text-slate-500">{fmtINR(paid)}</td>
                      <td className={`num ${num(due) > 0.5 ? "font-medium text-amber-700" : "text-slate-400"}`}>{num(due) > 0.5 ? fmtINR(due) : "Paid"}</td>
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
