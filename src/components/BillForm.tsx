import { prisma } from "@/lib/db";
import { stockByArticleRack } from "@/lib/services/stock";
import { num } from "@/lib/decimal";
import { shop } from "@/lib/config";
import { toInputDate } from "@/lib/format";
import { saleAction, purchaseAction } from "@/app/actions/billing";
import { LineItemsForm } from "./LineItemsForm";
import { Field } from "./ui";
import { SubmitButton } from "./SubmitButton";

export async function BillForm({ mode, defaultPartyId }: { mode: "sale" | "purchase"; defaultPartyId?: number }) {
  const [articles, racks, parties, stock, rates] = await Promise.all([
    prisma.article.findMany({ where: { active: true }, include: { materialType: true }, orderBy: { articleNo: "asc" } }),
    prisma.rack.findMany({ orderBy: { rackNo: "asc" } }),
    prisma.party.findMany({
      where: { type: { in: mode === "sale" ? ["CUSTOMER", "BOTH"] : ["SUPPLIER", "BOTH"] } }, orderBy: { name: "asc" },
    }),
    stockByArticleRack(),
    mode === "purchase" ? prisma.supplierRate.findMany() : Promise.resolve([]),
  ]);
  // "partyId|articleId|grade" → the rate that supplier charged last time
  const supplierRates = Object.fromEntries(rates.map((r) => [`${r.partyId}|${r.articleId}|${r.grade}`, num(r.ratePerM)]));
  const stockMap = Object.fromEntries(stock.map((s) => [`${s.articleId}:${s.rackId}`, num(s.meters)]));
  return (
    <form action={mode === "sale" ? saleAction : purchaseAction} className="card card-pad space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Date"><input type="date" name="date" defaultValue={toInputDate(new Date())} className="input" /></Field>
        {mode === "purchase" && <Field label="Supplier's bill no.*"><input name="supplierInvoiceNo" required className="input" /></Field>}
        {mode === "purchase" && <Field label="PO / order no."><input name="poNo" className="input" /></Field>}
      </div>
      {mode === "purchase" && (
        <details className="rounded-lg border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-medium text-slate-700">Transport and packing (optional)</summary>
          <div className="mt-3 grid gap-4 sm:grid-cols-4">
            <Field label="Transporter"><input name="transporter" className="input" /></Field>
            <Field label="LR no."><input name="lrNo" className="input" /></Field>
            <Field label="E-way bill no."><input name="ewayBillNo" className="input" /></Field>
            <Field label="Packages / rolls"><input name="packages" inputMode="numeric" className="input" /></Field>
            <Field label="Net weight (kg)"><input name="netWtKg" inputMode="decimal" className="input" /></Field>
            <Field label="Gross weight (kg)"><input name="grossWtKg" inputMode="decimal" className="input" /></Field>
          </div>
        </details>
      )}
      <LineItemsForm
        mode={mode}
        articles={articles.map((a) => ({
          id: a.id, articleNo: a.articleNo, name: a.name, material: a.materialType.name, gstRate: num(a.gstRate),
          rate: num(mode === "sale" ? a.ratePerM : a.purchaseRatePerM ?? a.ratePerM),
        }))}
        racks={racks.map((r) => ({ id: r.id, rackNo: r.rackNo }))}
        parties={parties.map((p) => ({ id: p.id, name: p.name, state: p.state }))}
        stock={stockMap}
        shopState={shop.state}
        defaultPartyId={defaultPartyId}
        supplierRates={supplierRates}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={mode === "sale" ? "Amount received now (₹)" : "Amount paid now (₹)"}><input name="paidAmount" inputMode="decimal" className="input" placeholder="0" /></Field>
        <Field label="Payment mode">
          <select name="paymentMode" className="input"><option>Cash</option><option>UPI</option><option>Bank</option><option>Cheque</option></select>
        </Field>
        <Field label="Notes"><input name="notes" className="input" placeholder={mode === "sale" ? "Transport, broker…" : "Transport, lot details…"} /></Field>
      </div>
      <div className="flex gap-2 border-t border-slate-100 pt-4">
        <SubmitButton>{mode === "sale" ? "Save bill" : "Save purchase"}</SubmitButton>
      </div>
    </form>
  );
}
