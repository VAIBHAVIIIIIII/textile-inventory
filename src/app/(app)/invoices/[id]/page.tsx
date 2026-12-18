import Link from "next/link";
import { RollTable } from "@/components/RollTable";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { shop } from "@/lib/config";
import { d, num, sum } from "@/lib/decimal";
import { amountInWords, fmtDate, fmtINR, fmtNum } from "@/lib/format";
import { Alert } from "@/components/ui";
import { PrintButton } from "@/components/PrintButton";

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const inv = await prisma.invoice.findUnique({
    where: { id },
    include: {
      party: true, lines: { include: { article: true, rack: true }, orderBy: { id: "asc" } }, payments: { orderBy: { date: "asc" } }, user: true,
      rolls: { include: { article: true, rack: true, supplier: true }, orderBy: [{ articleId: "asc" }, { rollNo: "asc" }] },
    },
  });
  if (!inv) notFound();
  const isSale = inv.kind === "SALE";
  const paid = sum(inv.payments, (p) => p.amount);
  const due = d(inv.total).minus(paid);
  const totalMeters = sum(inv.lines, (l) => l.meters);
  const igst = num(inv.igst) > 0;
  const from = isSale ? { name: shop.name, address: shop.address, gstin: shop.gstin, state: shop.state, phone: shop.phone }
    : { name: inv.party.name, address: inv.party.address, gstin: inv.party.gstin, state: inv.party.state, phone: inv.party.phone };
  const to = isSale ? { name: inv.party.name, address: inv.party.address, gstin: inv.party.gstin, state: inv.party.state, phone: inv.party.phone }
    : { name: shop.name, address: shop.address, gstin: shop.gstin, state: shop.state, phone: shop.phone };

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link href={isSale ? "/sales" : "/purchases"} className="link text-sm">← {isSale ? "All sales" : "All purchases"}</Link>
        <div className="flex gap-2">
          <Link href={`/parties/${inv.partyId}`} className="btn">{isSale ? "Customer ledger" : "Supplier ledger"}</Link>
          <PrintButton />
        </div>
      </div>
      <div className="no-print"><Alert notice={sp.notice} /></div>

      <article className="print-area receipt-card card mx-auto max-w-4xl p-6 sm:p-10">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <div className="text-2xl font-bold text-slate-900">{from.name}</div>
            {from.address && <div className="text-sm text-slate-600">{from.address}</div>}
            <div className="text-sm text-slate-600">
              {from.gstin && <>GSTIN {from.gstin} · </>}{from.state}{from.phone && <> · {from.phone}</>}
            </div>
          </div>
          <div className="text-right">
            <div className="text-lg font-semibold uppercase tracking-wide text-brand-700">{isSale ? "Tax invoice" : "Purchase bill"}</div>
            <div className="text-sm"><span className="text-slate-500">No.</span> <b>{inv.invoiceNo}</b></div>
            <div className="text-sm"><span className="text-slate-500">Date</span> {fmtDate(inv.date)}</div>
            {isSale && <div className="text-sm"><span className="text-slate-500">Place of supply</span> {inv.placeOfSupply}</div>}
            {inv.poNo && <div className="text-sm"><span className="text-slate-500">{isSale ? "Order no." : "PO / order no."}</span> {inv.poNo}</div>}
          </div>
        </header>

        <section className="grid gap-4 py-5 sm:grid-cols-2">
          <div>
            <div className="label">{isSale ? "Bill to" : "Received by"}</div>
            <div className="font-semibold">{to.name}</div>
            {to.address && <div className="text-sm text-slate-600">{to.address}</div>}
            <div className="text-sm text-slate-600">{to.gstin ? `GSTIN ${to.gstin}` : "Unregistered"}{to.state && ` · ${to.state}`}</div>
            {to.phone && <div className="text-sm text-slate-600">{to.phone}</div>}
          </div>
        </section>

        {(inv.transporter || inv.lrNo || inv.ewayBillNo || inv.packages) && (
          <section className="mb-4 flex flex-wrap gap-x-6 gap-y-1 rounded-lg bg-slate-50 px-4 py-2 text-sm text-slate-600">
            {inv.transporter && <span>Transporter <b className="text-slate-800">{inv.transporter}</b></span>}
            {inv.lrNo && <span>LR no. <b className="text-slate-800">{inv.lrNo}</b></span>}
            {inv.ewayBillNo && <span>E-way bill <b className="text-slate-800">{inv.ewayBillNo}</b></span>}
            {inv.packages && <span>Packages <b className="text-slate-800">{inv.packages}</b></span>}
            {inv.netWtKg && <span>Net wt <b className="text-slate-800">{fmtNum(inv.netWtKg)} kg</b></span>}
            {inv.grossWtKg && <span>Gross wt <b className="text-slate-800">{fmtNum(inv.grossWtKg)} kg</b></span>}
          </section>
        )}

        <div className="receipt-table">
        <table className="tbl">
          <thead>
            <tr><th>#</th><th>Article</th><th>HSN</th><th className="num">Meters</th><th className="num">Rate / m</th><th className="num">GST %</th><th className="num">Taxable value</th></tr>
          </thead>
          <tbody>
            {inv.lines.map((l, i) => (
              <tr key={l.id}>
                <td className="text-slate-500">{i + 1}</td>
                <td>
                  <div className="font-medium">{l.article.articleNo} · {l.article.name}</div>
                  <div className="text-xs text-slate-500">{l.article.blend ? `${l.article.blend} · ` : ""}{l.article.colour}{l.lotNo ? ` · lot ${l.lotNo}` : ""}{l.grade ? ` · grade ${l.grade}` : ""}<span className="no-print"> · rack {l.rack.rackNo}</span></div>
                </td>
                <td>{l.article.hsnCode}</td>
                <td className="num">{fmtNum(l.meters)}</td>
                <td className="num">{fmtINR(l.ratePerM)}</td>
                <td className="num">{num(l.gstRate)}%</td>
                <td className="num">{fmtINR(l.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td /><td className="font-medium">Total meters</td><td /><td className="num font-medium">{fmtNum(totalMeters)}</td><td colSpan={3} /></tr>
          </tfoot>
        </table>
        </div>

        <section className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="text-sm">
            <div className="label">Amount in words</div>
            <div className="font-medium">{amountInWords(num(inv.total))}</div>
            {inv.notes && (<><div className="label mt-4">Notes</div><div>{inv.notes}</div></>)}
          </div>
          <div className="space-y-1 text-sm">
            {num(inv.freight) > 0 && <Row k="Goods value" v={fmtINR(d(inv.subtotal).minus(inv.freight))} />}
            {num(inv.freight) > 0 && <Row k="Freight / insurance" v={fmtINR(inv.freight)} />}
            <Row k="Taxable value" v={fmtINR(inv.subtotal)} />
            {igst ? <Row k="IGST" v={fmtINR(inv.igst)} /> : (<><Row k="CGST" v={fmtINR(inv.cgst)} /><Row k="SGST" v={fmtINR(inv.sgst)} /></>)}
            {num(inv.roundOff) !== 0 && <Row k="Round off" v={fmtINR(inv.roundOff)} />}
            <div className="border-t border-slate-200 pt-1"><Row k="Total" v={fmtINR(inv.total)} bold /></div>
            <Row k={isSale ? "Received" : "Paid"} v={fmtINR(paid)} />
            <Row k="Balance due" v={num(due) > 0.5 ? fmtINR(due) : "Nil"} bold={num(due) > 0.5} />
          </div>
        </section>

        {isSale && (
          <footer className="mt-10 flex items-end justify-between border-t border-slate-200 pt-4 text-xs text-slate-500">
            <div>Goods once sold will be taken back only as per shop policy. Subject to local jurisdiction.</div>
            <div className="text-right"><div className="mb-8">For {shop.name}</div><div>Authorised signatory</div></div>
          </footer>
        )}
      </article>

      {inv.rolls.length > 0 && (
        <div className="no-print card mx-auto mt-4 max-w-4xl">
          <div className="card-pad pb-2 text-sm font-semibold">Rolls on this bill ({inv.rolls.length})</div>
          <RollTable rolls={inv.rolls} racks={[]} back={`/invoices/${inv.id}`} hide={["supplier"]} actions={false} />
        </div>
      )}

      {inv.payments.length > 0 && (
        <div className="no-print card mx-auto mt-4 max-w-4xl p-4 text-sm">
          <div className="label">Payments against this bill</div>
          {inv.payments.map((p) => (
            <div key={p.id} className="flex justify-between border-b border-slate-100 py-1 last:border-0">
              <span>{fmtDate(p.date)} · {p.mode}{p.reference ? ` · ${p.reference}` : ""}</span><span className="tabular-nums">{fmtINR(p.amount)}</span>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return <div className={`flex justify-between ${bold ? "font-semibold text-slate-900" : "text-slate-600"}`}><span>{k}</span><span className="tabular-nums">{v}</span></div>;
}
