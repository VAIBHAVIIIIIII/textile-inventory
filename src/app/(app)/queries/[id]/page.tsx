import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fmtDate, fmtDateTime, fmtM, label } from "@/lib/format";
import { updateQuery } from "@/app/actions/queries";
import { Alert, Badge, Card, ChannelBadge, Field, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default async function QueryPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  await requireUser();
  const { id } = await params;
  const sp = await searchParams;
  const q = await prisma.query.findUnique({
    where: { id: Number(id) || 0 },
    include: {
      channel: true, assignedTo: true, article: { include: { materialType: true } },
      order: { include: { lines: { include: { channelSku: { include: { article: true } }, returns: true } } } },
      notes: { include: { user: true }, orderBy: { at: "asc" } },
    },
  });
  if (!q) notFound();
  const [users, articles, related] = await Promise.all([
    prisma.user.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    prisma.article.findMany({ where: { active: true }, orderBy: { articleNo: "asc" } }),
    q.articleId ? prisma.query.count({ where: { articleId: q.articleId, id: { not: q.id } } }) : 0,
  ]);

  return (
    <>
      <PageHeader title={q.subject}
        subtitle={<span className="inline-flex flex-wrap items-center gap-2"><Badge value={q.status} /> {label(q.category)} · via {label(q.source)} · opened {fmtDate(q.openedAt)}{q.closedAt && ` · closed ${fmtDate(q.closedAt)}`}</span>}
        actions={<Link href="/queries" className="btn">All queries</Link>} />
      <Alert error={sp.error} notice={sp.notice} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Notes">
            {q.notes.length === 0 ? <p className="text-sm text-slate-500">No notes yet.</p> : (
              <ol className="space-y-3">
                {q.notes.map((n) => (
                  <li key={n.id} className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <div className="whitespace-pre-wrap">{n.body}</div>
                    <div className="mt-1 text-xs text-slate-500">{n.user?.name ?? "System"} · {fmtDateTime(n.at)}</div>
                  </li>
                ))}
              </ol>
            )}
            <form action={updateQuery} className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
              <input type="hidden" name="id" value={q.id} />
              <Field label="Add a note" className="sm:col-span-3"><textarea name="note" rows={3} className="input" placeholder="What you told the customer, what happens next" /></Field>
              <Field label="Status">
                <select name="status" defaultValue={q.status} className="input">{["OPEN", "WAITING", "CLOSED"].map((s) => <option key={s} value={s}>{s === "WAITING" ? "Waiting on customer" : label(s)}</option>)}</select>
              </Field>
              <Field label="Category">
                <select name="category" defaultValue={q.category} className="input">{["SIZE", "COLOUR", "QUALITY", "DELIVERY", "RETURN", "BILLING", "OTHER"].map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
              </Field>
              <Field label="Handled by">
                <select name="assignedToId" defaultValue={q.assignedToId ?? ""} className="input"><option value="">Nobody</option>{users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
              </Field>
              <Field label="Article" className="sm:col-span-2">
                <select name="articleId" defaultValue={q.articleId ?? ""} className="input"><option value="">—</option>{articles.map((a) => <option key={a.id} value={a.id}>{a.articleNo} · {a.name}</option>)}</select>
              </Field>
              <div className="flex items-end"><SubmitButton>Save</SubmitButton></div>
            </form>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Customer">
            <div className="text-sm">{q.customerName ?? "Not given"}</div>
            {q.customerContact && <div className="text-sm text-slate-600">{q.customerContact}</div>}
          </Card>
          {q.article && (
            <Card title="Material">
              <Link href={`/articles/${q.article.id}`} className="link">{q.article.articleNo} {q.article.name}</Link>
              <div className="text-sm text-slate-600">{q.article.materialType.name}{q.article.colour ? ` · ${q.article.colour}` : ""}</div>
              {related > 0 && <Link href={`/queries?status=ALL&articleId=${q.article.id}`} className="mt-2 block text-xs link">{related} other quer{related === 1 ? "y" : "ies"} about this article</Link>}
            </Card>
          )}
          {q.order && (
            <Card title="Order">
              <div className="flex items-center gap-2">{q.channel && <ChannelBadge code={q.channel.code} name={q.channel.name} />}<Link href={`/channels/orders/${q.order.id}`} className="link font-mono text-xs">{q.order.platformOrderId}</Link></div>
              <div className="mt-1 text-sm text-slate-600">{fmtDate(q.order.orderedAt)} · <Badge value={q.order.status} /></div>
              <ul className="mt-2 text-xs text-slate-600">
                {q.order.lines.map((l) => <li key={l.id}>{l.qty} × {l.channelSku ? `${l.channelSku.article.articleNo}` : l.platformSku}{l.meters ? ` (${fmtM(l.meters)})` : ""}{l.returns.length ? " · returned" : ""}</li>)}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
