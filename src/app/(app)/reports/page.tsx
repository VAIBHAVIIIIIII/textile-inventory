import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { parseRange } from "@/lib/dates";
import { toInputDate } from "@/lib/format";
import { buildReport, REPORTS, type ReportKey } from "@/lib/reports";
import { Card, Empty, PageHeader, TableWrap } from "@/components/ui";

export const metadata = { title: "Reports" };
const DATED: ReportKey[] = ["sales", "purchases", "sales-article", "channels", "pnl", "cashbook"];
const fmt = (v: string | number) => typeof v === "number" ? v.toLocaleString("en-IN", { maximumFractionDigits: 2 }) : v;

export default async function Reports({ searchParams }: { searchParams: Promise<{ tab?: string; from?: string; to?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const tab = (sp.tab && sp.tab in REPORTS ? sp.tab : "stock") as ReportKey;
  const { start, end } = parseRange(sp.from, sp.to, 30);
  const rep = await buildReport(tab, start, end);
  const range = DATED.includes(tab) ? `&from=${sp.from ?? toInputDate(start)}&to=${sp.to ?? toInputDate(new Date(end.getTime() - 1))}` : "";

  return (
    <>
      <PageHeader title="Reports" subtitle="Download any report as CSV for Excel, Tally or your accountant."
        actions={<a href={`/api/export/${tab}?x=1${range}`} className="btn btn-primary">Download CSV</a>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(REPORTS) as ReportKey[]).map((k) => (
          <Link key={k} href={`/reports?tab=${k}`} className={`btn btn-sm ${k === tab ? "border-brand-500 bg-brand-50 text-brand-700" : ""}`}>{REPORTS[k]}</Link>
        ))}
      </div>
      {DATED.includes(tab) && (
        <form className="mb-4 flex flex-wrap items-end gap-2">
          <input type="hidden" name="tab" value={tab} />
          <label><span className="label">From</span><input type="date" name="from" defaultValue={sp.from ?? toInputDate(start)} className="input" /></label>
          <label><span className="label">To</span><input type="date" name="to" defaultValue={sp.to ?? toInputDate(new Date(end.getTime() - 1))} className="input" /></label>
          <button className="btn">Show</button>
        </form>
      )}
      <Card title={rep.title} pad={false}>
        {rep.rows.length === 0 ? <Empty>Nothing in this period.</Empty> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr>{rep.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {rep.rows.map((r, i) => (
                  <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === "number" ? "num" : v === "Low" || v === "UNMAPPED" || String(v).startsWith("Negative") ? "text-rose-600" : ""}>{fmt(v)}</td>)}</tr>
                ))}
                {rep.totals && <tr className="font-semibold">{rep.totals.map((v, j) => <td key={j} className={typeof v === "number" ? "num" : ""}>{fmt(v)}</td>)}</tr>}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    </>
  );
}
