import type { Article, MaterialType, Rack } from "@prisma/client";
import { saveArticle } from "@/app/actions/inventory";
import { Field } from "./ui";
import { SubmitButton } from "./SubmitButton";

export function ArticleForm({ article, materials, racks }: {
  article?: Article & { materialType: MaterialType }; materials: MaterialType[]; racks: Rack[];
}) {
  const v = (x: unknown) => (x === null || x === undefined ? "" : String(x));
  return (
    <form action={saveArticle} className="card card-pad space-y-5">
      {article && <input type="hidden" name="id" value={article.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Article no.*"><input name="articleNo" required defaultValue={v(article?.articleNo)} className="input uppercase" placeholder="RY-205" /></Field>
        <Field label="Article name*" className="sm:col-span-2"><input name="name" required defaultValue={v(article?.name)} className="input" placeholder="Rayon printed" /></Field>
        <Field label="Type of material*" hint="Pick one or type a new type">
          <input name="material" list="materials" required defaultValue={v(article?.materialType.name)} className="input" placeholder="Cotton" />
          <datalist id="materials">{materials.map((m) => <option key={m.id} value={m.name} />)}</datalist>
        </Field>
        <Field label="Colour / design"><input name="colour" defaultValue={v(article?.colour)} className="input" placeholder="Floral red" /></Field>
        <Field label="Mill design ref / material no." hint="As printed on the mill's bill or packing list"><input name="supplierCode" defaultValue={v(article?.supplierCode)} className="input" placeholder="Y3010306-04" /></Field>
        <Field label="Blend"><input name="blend" defaultValue={v(article?.blend)} className="input" placeholder="Cotton 70%, Tencel 30%" /></Field>
        <Field label="Width (inches)"><input name="widthIn" inputMode="decimal" defaultValue={v(article?.widthIn)} className="input" placeholder="44" /></Field>
        <Field label="Sale rate per meter (₹)*"><input name="ratePerM" required inputMode="decimal" defaultValue={v(article?.ratePerM)} className="input" /></Field>
        <Field label="Purchase rate per meter (₹)"><input name="purchaseRatePerM" inputMode="decimal" defaultValue={v(article?.purchaseRatePerM)} className="input" /></Field>
        <Field label="Minimum stock (m)" hint="Shows a low-stock alert at or below this"><input name="minStockM" inputMode="decimal" defaultValue={v(article?.minStockM ?? 0)} className="input" /></Field>
        <Field label="HSN code"><input name="hsnCode" defaultValue={v(article?.hsnCode ?? "5208")} className="input" /></Field>
        <Field label="GST rate (%)"><input name="gstRate" inputMode="decimal" defaultValue={v(article?.gstRate ?? 5)} className="input" /></Field>
      </div>
      <Field label="Notes"><textarea name="notes" rows={2} defaultValue={v(article?.notes)} className="input" /></Field>
      {!article && (
        <div className="rounded-lg bg-slate-50 p-4">
          <div className="mb-2 text-sm font-medium">Opening stock (optional)</div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Meters on hand"><input name="openingMeters" inputMode="decimal" className="input" /></Field>
            <Field label="Rack">
              <select name="openingRackId" className="input">
                <option value="">Choose…</option>
                {racks.map((r) => <option key={r.id} value={r.id}>{r.rackNo}{r.location ? ` · ${r.location}` : ""}</option>)}
              </select>
            </Field>
          </div>
        </div>
      )}
      <div className="flex gap-2">
        <SubmitButton>{article ? "Save changes" : "Add article"}</SubmitButton>
      </div>
    </form>
  );
}
