import Link from "next/link";
import type { Roll, Rack, Article, Party } from "@prisma/client";
import { fmtDate, fmtNum } from "@/lib/format";
import { moveRoll, setRollStatus } from "@/app/actions/rolls";
import { Badge, Empty, TableWrap } from "./ui";

type Row = Roll & { rack: Rack; article: Article; supplier: Party | null };

/** Rolls with their rack, lot and grade. `hide` drops columns the page already shows. */
export function RollTable({ rolls, racks, back, hide = [], actions = true }: {
  rolls: Row[]; racks: Rack[]; back: string; hide?: ("article" | "rack" | "supplier")[]; actions?: boolean;
}) {
  if (!rolls.length) return <Empty>No rolls recorded here yet. Rolls are added when you import a mill packing list.</Empty>;
  return (
    <TableWrap>
      <table className="tbl">
        <thead>
          <tr>
            <th>Roll no.</th>{!hide.includes("article") && <th>Article</th>}<th>Lot</th><th>Grade</th>
            <th className="num">Meters</th><th className="num">Net kg</th>{!hide.includes("rack") && <th>Rack</th>}
            {!hide.includes("supplier") && <th>From</th>}<th>Status</th>{actions && <th />}
          </tr>
        </thead>
        <tbody>
          {rolls.map((r) => (
            <tr key={r.id}>
              <td className="font-medium">{r.rollNo}{r.pieces && <div className="text-xs text-slate-500">{r.pieces}</div>}</td>
              {!hide.includes("article") && <td><Link href={`/articles/${r.articleId}`} className="link">{r.article.articleNo}</Link><div className="text-xs text-slate-500">{r.article.name}</div></td>}
              <td className="text-xs">{r.lotNo ?? "—"}</td>
              <td>{r.grade ?? "—"}</td>
              <td className="num">{fmtNum(r.meters)}</td>
              <td className="num text-slate-500">{r.netWtKg ? fmtNum(r.netWtKg) : "—"}</td>
              {!hide.includes("rack") && <td><Link href={`/racks/${r.rackId}`} className="link">{r.rack.rackNo}</Link></td>}
              {!hide.includes("supplier") && (
                <td className="text-xs text-slate-500">
                  {r.supplier?.name ?? "—"}<br />
                  {r.invoiceId ? <Link className="link" href={`/invoices/${r.invoiceId}`}>{fmtDate(r.receivedAt)}</Link> : fmtDate(r.receivedAt)}
                </td>
              )}
              <td><Badge value={r.status} text={r.status === "IN_STOCK" ? "Full roll" : r.status === "CUT" ? "Cut" : "Finished"} /></td>
              {actions && (
                <td>
                  <div className="flex flex-wrap gap-1">
                    {r.status !== "CUT" && <StatusBtn id={r.id} status="CUT" back={back} label="Cut" />}
                    {r.status !== "FINISHED" && <StatusBtn id={r.id} status="FINISHED" back={back} label="Finished" />}
                    {r.status !== "IN_STOCK" && <StatusBtn id={r.id} status="IN_STOCK" back={back} label="Full" />}
                    {r.status === "IN_STOCK" && (
                      <form action={moveRoll} className="flex gap-1">
                        <input type="hidden" name="id" value={r.id} /><input type="hidden" name="back" value={back} />
                        <select name="toRackId" className="input py-0.5 text-xs" defaultValue="" aria-label="Move to rack">
                          <option value="" disabled>Move to…</option>
                          {racks.filter((x) => x.id !== r.rackId).map((x) => <option key={x.id} value={x.id}>{x.rackNo}</option>)}
                        </select>
                        <button className="btn btn-sm">Move</button>
                      </form>
                    )}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </TableWrap>
  );
}

function StatusBtn({ id, status, back, label }: { id: number; status: string; back: string; label: string }) {
  return (
    <form action={setRollStatus}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} /><input type="hidden" name="back" value={back} />
      <button className="btn btn-sm">{label}</button>
    </form>
  );
}
