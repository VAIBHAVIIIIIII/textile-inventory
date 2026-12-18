import Link from "next/link";
import { prisma } from "@/lib/db";
import { partyBalances } from "@/lib/services/invoices";
import { num } from "@/lib/decimal";
import { fmtINR } from "@/lib/format";
import { Alert, Badge, Card, Empty, PageHeader, TableWrap } from "@/components/ui";

export const metadata = { title: "Customers & suppliers" };

export default async function Parties({ searchParams }: { searchParams: Promise<{ type?: string; q?: string; notice?: string }> }) {
  const sp = await searchParams;
  const q = sp.q?.trim();
  const parties = await prisma.party.findMany({
    where: {
      ...(sp.type === "CUSTOMER" ? { type: { in: ["CUSTOMER", "BOTH"] } } : sp.type === "SUPPLIER" ? { type: { in: ["SUPPLIER", "BOTH"] } } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }, { gstin: { contains: q, mode: "insensitive" } }] } : {}),
    },
    include: { _count: { select: { invoices: true } } },
    orderBy: { name: "asc" },
  });
  const bal = await partyBalances(parties.map((p) => p.id));
  const receivable = [...bal.values()].filter((b) => b.gt(0)).reduce((s, b) => s + num(b), 0);
  const payable = [...bal.values()].filter((b) => b.lt(0)).reduce((s, b) => s - num(b), 0);
  return (
    <>
      <PageHeader title="Customers & suppliers" subtitle={<>To collect {fmtINR(receivable)} · To pay {fmtINR(payable)}</>}
        actions={<><Link href="/parties/new?type=CUSTOMER" className="btn btn-primary">New customer</Link><Link href="/parties/new?type=SUPPLIER" className="btn">New supplier</Link></>} />
      <Alert notice={sp.notice} />
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Name, phone or GSTIN" className="input max-w-xs" />
        <select name="type" defaultValue={sp.type ?? ""} className="input max-w-[160px]">
          <option value="">Everyone</option><option value="CUSTOMER">Customers</option><option value="SUPPLIER">Suppliers</option>
        </select>
        <button className="btn">Filter</button>
      </form>
      <Card pad={false}>
        {parties.length === 0 ? <Empty>No one matches.</Empty> : (
          <TableWrap>
            <table className="tbl">
              <thead><tr><th>Name</th><th>Type</th><th>Phone</th><th>GSTIN</th><th>State</th><th className="num">Bills</th><th className="num">Balance</th></tr></thead>
              <tbody>
                {parties.map((p) => {
                  const b = num(bal.get(p.id));
                  return (
                    <tr key={p.id}>
                      <td><Link href={`/parties/${p.id}`} className="link">{p.name}</Link></td>
                      <td><Badge value={p.type} /></td>
                      <td className="text-slate-500">{p.phone ?? "—"}</td>
                      <td className="font-mono text-xs text-slate-500">{p.gstin ?? "—"}</td>
                      <td className="text-slate-500">{p.state ?? "—"}</td>
                      <td className="num">{p._count.invoices}</td>
                      <td className={`num font-medium ${b > 0.5 ? "text-amber-700" : b < -0.5 ? "text-sky-700" : "text-slate-400"}`}>
                        {Math.abs(b) < 0.5 ? "Settled" : b > 0 ? `${fmtINR(b)} to collect` : `${fmtINR(-b)} to pay`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        )}
      </Card>
    </>
  );
}
