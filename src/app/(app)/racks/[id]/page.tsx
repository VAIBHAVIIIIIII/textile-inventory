import Link from "next/link";
import { RollTable } from "@/components/RollTable";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { stockByArticleRack } from "@/lib/services/stock";
import { num, d } from "@/lib/decimal";
import { fmtDateTime, fmtM, label } from "@/lib/format";
import { saveRack, transferAction } from "@/app/actions/inventory";
import { Alert, Badge, Card, Empty, Field, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default async function RackPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }> }) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const rack = await prisma.rack.findUnique({ where: { id } });
  if (!rack) notFound();
  const [stock, racks, articles, lots, recent, rolls] = await Promise.all([
    stockByArticleRack({ rackId: id }),
    prisma.rack.findMany({ orderBy: { rackNo: "asc" } }),
    prisma.article.findMany({ include: { materialType: true } }),
    prisma.stockMovement.groupBy({ by: ["articleId", "lotNo"], where: { rackId: id, lotNo: { not: null } }, _sum: { meters: true } }),
    prisma.stockMovement.findMany({ where: { rackId: id }, orderBy: { at: "desc" }, take: 15, include: { article: true } }),
    prisma.roll.findMany({ where: { rackId: id, status: { in: ["IN_STOCK", "CUT"] } }, include: { rack: true, article: true, supplier: true }, orderBy: [{ articleId: "asc" }, { rollNo: "asc" }], take: 300 }),
  ]);
  const art = new Map(articles.map((a) => [a.id, a]));
  const total = stock.reduce((s, x) => s + num(x.meters), 0);
  const back = `/racks/${id}`;
  return (
    <>
      <PageHeader title={`Rack ${rack.rackNo}`} subtitle={`${rack.location ?? "No location"} · ${fmtM(total)}${rack.capacityM ? ` of ${fmtM(rack.capacityM)}` : ""}`} />
      <Alert error={sp.error} notice={sp.notice} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Articles on this rack" pad={false} className="lg:col-span-2">
          {stock.length === 0 ? <Empty>This rack is empty.</Empty> : (
            <TableWrap>
              <table className="tbl">
                <thead><tr><th>Article</th><th>Material</th><th>Lots on this rack</th><th className="num">Meters</th></tr></thead>
                <tbody>
                  {stock.sort((a, b) => num(b.meters) - num(a.meters)).map((s) => {
                    const a = art.get(s.articleId)!;
                    const l = lots.filter((x) => x.articleId === s.articleId && d(x._sum.meters).gt(0));
                    return (
                      <tr key={s.articleId}>
                        <td><Link href={`/articles/${a.id}`} className="link">{a.articleNo}</Link> <span className="text-slate-500">{a.name}</span></td>
                        <td>{a.materialType.name}</td>
                        <td className="text-xs text-slate-500">{l.map((x) => `${x.lotNo} (${num(x._sum.meters)} m)`).join(", ") || "—"}</td>
                        <td className={`num font-semibold ${num(s.meters) < 0 ? "text-rose-600" : ""}`}>{fmtM(s.meters)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableWrap>
          )}
        </Card>
        <div className="space-y-6">
          <Card title="Move stock off this rack">
            {stock.filter((s) => num(s.meters) > 0).length === 0 ? <p className="text-sm text-slate-500">Nothing to move.</p> : (
              <form action={transferAction} className="space-y-3">
                <input type="hidden" name="fromRackId" value={id} /><input type="hidden" name="back" value={back} />
                <Field label="Article">
                  <select name="articleId" className="input">
                    {stock.filter((s) => num(s.meters) > 0).map((s) => <option key={s.articleId} value={s.articleId}>{art.get(s.articleId)?.articleNo} · {num(s.meters)} m</option>)}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="To rack">
                    <select name="toRackId" className="input">{racks.filter((r) => r.id !== id).map((r) => <option key={r.id} value={r.id}>{r.rackNo}</option>)}</select>
                  </Field>
                  <Field label="Meters"><input name="meters" required inputMode="decimal" className="input" /></Field>
                </div>
                <SubmitButton className="btn btn-primary w-full">Move</SubmitButton>
              </form>
            )}
          </Card>
          <Card title="Rack details">
            <form action={saveRack} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <Field label="Rack no."><input name="rackNo" defaultValue={rack.rackNo} className="input" /></Field>
              <Field label="Location"><input name="location" defaultValue={rack.location ?? ""} className="input" /></Field>
              <Field label="Capacity (m)"><input name="capacityM" defaultValue={rack.capacityM?.toString() ?? ""} className="input" /></Field>
              <SubmitButton className="btn w-full">Save</SubmitButton>
            </form>
          </Card>
        </div>
      </div>
      <Card title={`Rolls on this rack (${rolls.length})`} pad={false} className="mt-6">
        <RollTable rolls={rolls} racks={racks} back={back} hide={["rack"]} />
      </Card>
      <Card title="Recent activity" pad={false} className="mt-6">
        <TableWrap>
          <table className="tbl">
            <thead><tr><th>When</th><th>Article</th><th>Type</th><th>Note</th><th className="num">Meters</th></tr></thead>
            <tbody>{recent.map((m) => (
              <tr key={m.id}>
                <td className="whitespace-nowrap text-slate-500">{fmtDateTime(m.at)}</td>
                <td>{m.article.articleNo}</td>
                <td><Badge value={m.type} text={label(m.type)} /></td>
                <td className="text-slate-500">{m.note ?? ""}</td>
                <td className={`num ${num(m.meters) < 0 ? "text-rose-600" : "text-emerald-700"}`}>{num(m.meters) > 0 ? "+" : ""}{fmtM(m.meters)}</td>
              </tr>
            ))}</tbody>
          </table>
        </TableWrap>
      </Card>
    </>
  );
}
