import Link from "next/link";
import { prisma } from "@/lib/db";
import { stockByArticleRack } from "@/lib/services/stock";
import { num } from "@/lib/decimal";
import { fmtM } from "@/lib/format";
import { saveRack } from "@/app/actions/inventory";
import { Alert, Bar, Card, Field, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Racks" };

export default async function Racks({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const sp = await searchParams;
  const [racks, stock, articles] = await Promise.all([
    prisma.rack.findMany({ orderBy: { rackNo: "asc" } }), stockByArticleRack(), prisma.article.findMany({ select: { id: true, articleNo: true } }),
  ]);
  const artNo = new Map(articles.map((a) => [a.id, a.articleNo]));
  const total = stock.reduce((s, x) => s + num(x.meters), 0);
  return (
    <>
      <PageHeader title="Racks" subtitle={`${racks.length} racks · ${fmtM(total)} stored`} />
      <Alert error={sp.error} notice={sp.notice} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {racks.map((r) => {
          const items = stock.filter((s) => s.rackId === r.id).sort((a, b) => num(b.meters) - num(a.meters));
          const m = items.reduce((s, x) => s + num(x.meters), 0);
          const cap = r.capacityM ? num(r.capacityM) : 0;
          return (
            <Link key={r.id} href={`/racks/${r.id}`} className="card card-pad block transition hover:border-brand-500">
              <div className="flex items-baseline justify-between">
                <div className="text-lg font-semibold">{r.rackNo}</div>
                <div className="text-sm tabular-nums text-slate-600">{fmtM(m)}</div>
              </div>
              <div className="text-xs text-slate-500">{r.location ?? "No location set"}</div>
              {cap > 0 && (
                <div className="mt-3">
                  <Bar value={m} max={cap} tone={m / cap > 0.9 ? "bg-amber-500" : "bg-brand-500"} />
                  <div className="mt-1 text-xs text-slate-500">{Math.round((m / cap) * 100)}% of {fmtM(cap)}</div>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-1">
                {items.slice(0, 5).map((i) => (
                  <span key={i.articleId} className={`badge ${num(i.meters) < 0 ? "bg-rose-50 text-rose-700" : "bg-slate-100 text-slate-600"}`}>
                    {artNo.get(i.articleId)} · {num(i.meters)}
                  </span>
                ))}
                {items.length > 5 && <span className="badge bg-slate-100 text-slate-500">+{items.length - 5} more</span>}
                {items.length === 0 && <span className="text-xs text-slate-400">Empty</span>}
              </div>
            </Link>
          );
        })}
      </div>
      <Card title="Add a rack" className="mt-6 max-w-2xl">
        <form action={saveRack} className="grid gap-3 sm:grid-cols-4">
          <Field label="Rack no."><input name="rackNo" required className="input uppercase" placeholder="R-11" /></Field>
          <Field label="Location" className="sm:col-span-2"><input name="location" className="input" placeholder="First floor, bay G" /></Field>
          <Field label="Capacity (m)"><input name="capacityM" inputMode="decimal" className="input" /></Field>
          <div className="sm:col-span-4"><SubmitButton>Add rack</SubmitButton></div>
        </form>
      </Card>
    </>
  );
}
