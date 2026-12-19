import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { fmtDate } from "@/lib/dates";
import { mtr } from "@/lib/meters";
import { PageHead } from "@/components/ui";
import { IconInward } from "@/components/icons";

export const metadata = { title: "Deliveries" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireUser();
  const { lang } = await getT();
  const inwards = await prisma.inward.findMany({
    orderBy: { inwardDate: "desc" }, take: 100,
    include: { merchant: true, createdBy: { select: { name: true } }, items: { select: { usableCm: true } } },
  });
  return (
    <div>
      <PageHead icon={<IconInward className="h-8 w-8" />} title="Deliveries" tone="bg-inw" lang={lang}>
        <Link href="/inward/new" className="btn border-white bg-white text-inw">+ New rolls</Link>
      </PageHead>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Date</th><th>Merchant</th><th>Invoice</th><th className="num">Rolls</th><th className="num">Usable meters</th><th>Entered by</th></tr></thead>
          <tbody>
            {inwards.map((i) => (
              <tr key={i.id}>
                <td className="whitespace-nowrap">{fmtDate(i.inwardDate)}</td>
                <td className="font-bold">{i.merchant.name}</td>
                <td><Link href={`/inward/${i.id}`} className="link">{i.invoiceNo}</Link></td>
                <td className="num">{i.items.length}</td>
                <td className="num font-bold">{mtr(i.items.reduce((a, x) => a + x.usableCm, 0))}</td>
                <td>{i.createdBy.name}</td>
              </tr>
            ))}
            {!inwards.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">No deliveries yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
