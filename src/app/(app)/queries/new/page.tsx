import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { label } from "@/lib/format";
import { createQuery } from "@/app/actions/queries";
import { Alert, Card, Field, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Log a query" };

export default async function NewQuery({ searchParams }: { searchParams: Promise<{ articleId?: string; orderRef?: string; error?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [articles, users] = await Promise.all([
    prisma.article.findMany({ where: { active: true }, orderBy: { articleNo: "asc" } }),
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  return (
    <div className="max-w-2xl">
      <PageHeader title="Log a customer query" subtitle="Add the marketplace order ID if there is one; the app links the channel and the material for you." />
      <Alert error={sp.error} />
      <Card>
        <form action={createQuery} className="grid gap-4 sm:grid-cols-2">
          <Field label="What did the customer ask?" className="sm:col-span-2"><input name="subject" required className="input" placeholder="e.g. Colour looks darker than the photo" /></Field>
          <Field label="Customer name"><input name="customerName" className="input" /></Field>
          <Field label="Phone or email"><input name="customerContact" className="input" /></Field>
          <Field label="Came in by">
            <select name="source" className="input">{["WHATSAPP", "PHONE", "EMAIL", "MARKETPLACE", "WALK_IN"].map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
          </Field>
          <Field label="Category">
            <select name="category" className="input">{["SIZE", "COLOUR", "QUALITY", "DELIVERY", "RETURN", "BILLING", "OTHER"].map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
          </Field>
          <Field label="Marketplace order ID (optional)" hint="Amazon, Flipkart or Meesho order number">
            <input name="orderRef" defaultValue={sp.orderRef} className="input font-mono" />
          </Field>
          <Field label="Article (optional)" hint="Filled from the order if left blank">
            <select name="articleId" defaultValue={sp.articleId ?? ""} className="input">
              <option value="">—</option>{articles.map((a) => <option key={a.id} value={a.id}>{a.articleNo} · {a.name}</option>)}
            </select>
          </Field>
          <Field label="Who handles it">
            <select name="assignedToId" defaultValue={user.uid} className="input">{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
          </Field>
          <Field label="First note (optional)" className="sm:col-span-2"><textarea name="note" rows={3} className="input" /></Field>
          <div className="sm:col-span-2"><SubmitButton>Save query</SubmitButton></div>
        </form>
      </Card>
    </div>
  );
}
