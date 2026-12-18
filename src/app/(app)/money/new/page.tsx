import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { toInputDate } from "@/lib/format";
import { IN_CATEGORIES, MODES, OUT_CATEGORIES } from "@/lib/services/money";
import { cashEntryAction } from "@/app/actions/money";
import { Alert, Field, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Add money entry" };

export default async function NewCashEntry({ searchParams }: { searchParams: Promise<{ dir?: string; error?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const dir = sp.dir === "IN" ? "IN" : "OUT";
  const cats = dir === "IN" ? IN_CATEGORIES : OUT_CATEGORIES;
  return (
    <>
      <PageHeader title={dir === "IN" ? "Add money in" : "Add an expense"}
        subtitle={dir === "IN" ? "Marketplace payouts, other income, or cash you put into the business" : "Rent, salaries, electricity, marketplace fees and other spending"} />
      <div className="mb-4 flex gap-2">
        <Link href="/money/new?dir=OUT" className={`btn btn-sm ${dir === "OUT" ? "btn-active" : ""}`}>Expense</Link>
        <Link href="/money/new?dir=IN" className={`btn btn-sm ${dir === "IN" ? "btn-active" : ""}`}>Money in</Link>
      </div>
      <Alert error={sp.error} />
      <form action={cashEntryAction} className="card card-pad grid max-w-2xl gap-4 sm:grid-cols-2">
        <input type="hidden" name="direction" value={dir} />
        <Field label="Category">
          <select name="category" className="input" required defaultValue={cats[0]}>
            {cats.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Amount (₹)"><input name="amount" type="number" step="0.01" min="0.01" required className="input" inputMode="decimal" /></Field>
        <Field label="Date"><input name="date" type="date" defaultValue={toInputDate(new Date())} className="input" /></Field>
        <Field label="Paid by">
          <select name="mode" className="input" defaultValue="Cash">{MODES.map((m) => <option key={m}>{m}</option>)}</select>
        </Field>
        <Field label={dir === "IN" ? "Received from" : "Paid to"}><input name="paidTo" className="input" placeholder={dir === "IN" ? "e.g. Amazon" : "e.g. landlord, electricity board"} /></Field>
        <Field label="Reference"><input name="reference" className="input" placeholder="Receipt, UTR or cheque no." /></Field>
        <Field label="Notes" className="sm:col-span-2"><textarea name="notes" rows={2} className="input" /></Field>
        {dir === "IN" && (
          <p className="text-xs text-slate-500 sm:col-span-2">
            A marketplace payout is money in but not extra profit: the orders behind it are already counted as sales. Record the fees taken from it as an expense under Marketplace fees.
          </p>
        )}
        <div className="flex gap-2 sm:col-span-2">
          <SubmitButton>{dir === "IN" ? "Save money in" : "Save expense"}</SubmitButton>
          <Link href="/money" className="btn">Cancel</Link>
        </div>
      </form>
    </>
  );
}
