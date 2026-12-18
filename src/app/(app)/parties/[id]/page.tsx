import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { d, num, sum } from "@/lib/decimal";
import { fmtDate, fmtINR, fmtM, toInputDate } from "@/lib/format";
import { paymentAction } from "@/app/actions/billing";
import { Alert, Badge, Card, Field, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default async function PartyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }> }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const party = await prisma.party.findUnique({
    where: { id },
    include: { invoices: { include: { lines: { include: { article: { include: { materialType: true } } } } } }, payments: { include: { invoice: true } } },
  });
  if (!party) notFound();

  type Entry = { date: Date; kind: string; ref: string; href?: string; debit: number; credit: number };
  const entries: Entry[] = [
    ...party.invoices.map((i) => ({
      date: i.date, kind: i.kind === "SALE" ? "Sale bill" : "Purchase bill", ref: i.invoiceNo, href: `/invoices/${i.id}`,
      debit: i.kind === "SALE" ? num(i.total) : 0, credit: i.kind === "PURCHASE" ? num(i.total) : 0,
    })),
    ...party.payments.map((p) => ({
      date: p.date, kind: p.direction === "IN" ? `Received (${p.mode})` : `Paid (${p.mode})`,
      ref: [p.reference, p.invoice ? `for ${p.invoice.invoiceNo}` : ""].filter(Boolean).join(" "),
      debit: p.direction === "OUT" ? num(p.amount) : 0, credit: p.direction === "IN" ? num(p.amount) : 0,
    })),
  ].sort((a, b) => +a.date - +b.date);
  let running = num(party.openingBalance);
  const rows = entries.map((e) => { running += e.debit - e.credit; return { ...e, balance: running }; });
  const balance = running;

  const sold = party.invoices.filter((i) => i.kind === "SALE");
  const bought = party.invoices.filter((i) => i.kind === "PURCHASE");
  const byMaterial = new Map<string, number>();
  for (const i of party.invoices) for (const l of i.lines) byMaterial.set(l.article.materialType.name, (byMaterial.get(l.article.materialType.name) ?? 0) + num(l.meters));
  const openBills = party.invoices
    .map((i) => ({ i, due: d(i.total).minus(sum(party.payments.filter((p) => p.invoiceId === i.id), (p) => p.amount)) }))
    .filter((x) => x.due.gt(0.5));
  const isSupplier = party.type === "SUPPLIER" || (party.type === "BOTH" && balance < 0);

  return (
    <>
      <PageHeader
        title={party.name}
        subtitle={<><Badge value={party.type} /> {party.phone && <>· {party.phone} </>}{party.gstin && <>· GSTIN {party.gstin} </>}{party.state && <>· {party.state}</>}</>}
        actions={<>
          {party.type !== "SUPPLIER" && <Link href={`/sales/new?partyId=${id}`} className="btn btn-primary">New sale</Link>}
          {party.type !== "CUSTOMER" && <Link href={`/purchases/new?partyId=${id}`} className="btn">New purchase</Link>}
          <Link href={`/parties/${id}/edit`} className="btn">Edit</Link>
        </>}
      />
      <Alert error={sp.error} notice={sp.notice} />
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="card card-pad"><div className="label">Balance</div>
          <div className={`text-2xl font-semibold ${balance > 0.5 ? "text-amber-700" : balance < -0.5 ? "text-sky-700" : ""}`}>{fmtINR(Math.abs(balance))}</div>
          <div className="text-xs text-slate-500">{Math.abs(balance) < 0.5 ? "settled" : balance > 0 ? "they owe you" : "you owe them"}</div></div>
        <div className="card card-pad"><div className="label">Sold to them</div><div className="text-2xl font-semibold">{fmtINR(sum(sold, (i) => i.total))}</div>
          <div className="text-xs text-slate-500">{sold.length} bills · {fmtM(sum(sold.flatMap((i) => i.lines), (l) => l.meters))}</div></div>
        <div className="card card-pad"><div className="label">Bought from them</div><div className="text-2xl font-semibold">{fmtINR(sum(bought, (i) => i.total))}</div>
          <div className="text-xs text-slate-500">{bought.length} bills · {fmtM(sum(bought.flatMap((i) => i.lines), (l) => l.meters))}</div></div>
        <div className="card card-pad"><div className="label">Materials</div>
          <div className="mt-1 text-sm">{[...byMaterial.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m, v]) => `${m} ${fmtM(v)}`).join(" · ") || "—"}</div></div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Ledger" pad={false} className="lg:col-span-2">
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>Date</th><th>Entry</th><th>Reference</th><th className="num">Debit</th><th className="num">Credit</th><th className="num">Balance</th></tr></thead>
              <tbody>
                <tr><td className="text-slate-500">—</td><td>Opening balance</td><td /><td /><td /><td className="num">{fmtINR(party.openingBalance)}</td></tr>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap">{fmtDate(r.date)}</td>
                    <td>{r.kind}</td>
                    <td>{r.href ? <Link href={r.href} className="link">{r.ref}</Link> : <span className="text-slate-500">{r.ref}</span>}</td>
                    <td className="num">{r.debit ? fmtINR(r.debit) : ""}</td>
                    <td className="num">{r.credit ? fmtINR(r.credit) : ""}</td>
                    <td className="num font-medium">{fmtINR(r.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <p className="px-4 py-2 text-xs text-slate-500">Debit raises what they owe you (sales, payments you made). Credit lowers it (payments received, purchases).</p>
        </Card>
        <Card title="Record a payment">
          <form action={paymentAction} className="space-y-3">
            <input type="hidden" name="partyId" value={id} />
            <Field label="Direction">
              <select name="direction" defaultValue={isSupplier ? "OUT" : "IN"} className="input">
                <option value="IN">Received from {party.name}</option><option value="OUT">Paid to {party.name}</option>
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount (₹)"><input name="amount" required inputMode="decimal" className="input" /></Field>
              <Field label="Date"><input type="date" name="date" defaultValue={toInputDate(new Date())} className="input" /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Mode"><select name="mode" className="input"><option>Cash</option><option>UPI</option><option>Bank</option><option>Cheque</option></select></Field>
              <Field label="Reference"><input name="reference" className="input" placeholder="UTR / cheque no." /></Field>
            </div>
            <Field label="Against bill">
              <select name="invoiceId" className="input">
                <option value="">On account</option>
                {openBills.map(({ i, due }) => <option key={i.id} value={i.id}>{i.invoiceNo} · due {fmtINR(due)}</option>)}
              </select>
            </Field>
            <SubmitButton className="btn btn-primary w-full">Save payment</SubmitButton>
          </form>
        </Card>
      </div>
    </>
  );
}
