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
  const [articles, racks, parties, stock] = await Promise.all([
    prisma.article.findMany({ where: { active: true }, include: { materialType: true }, orderBy: { articleNo: "asc" } }),
    prisma.rack.findMany({ orderBy: { rackNo: "asc" } }),
    prisma.party.findMany({
      where: { type: { in: mode === "sale" ? ["CUSTOMER", "BOTH"] : ["SUPPLIER", "BOTH"] } }, orderBy: { name: "asc" },
    }),
    stockByArticleRack(),
  ]);
  const stockMap = Object.fromEntries(stock.map((s) => [`${s.articleId}:${s.rackId}`, num(s.meters)]));
  return (
    <form action={mode === "sale" ? saleAction : purchaseAction} className="card card-pad space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Date"><input type="date" name="date" defaultValue={toInputDate(new Date())} className="input" /></Field>
        {mode === "purchase" && <Field label="Supplier's bill no.*"><input name="supplierInvoiceNo" required className="input" /></Field>}
      </div>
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
