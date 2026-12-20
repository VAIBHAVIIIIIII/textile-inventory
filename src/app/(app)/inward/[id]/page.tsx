import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, isOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { fmtDate } from "@/lib/dates";
import { mtr } from "@/lib/meters";
import { Code, Notice, PageHead, StatusPill } from "@/components/ui";
import { IconInward, IconPrinter } from "@/components/icons";

export const metadata = { title: "Delivery" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ new?: string }> }) {
  const user = await requireUser();
  const { lang, t } = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const owner = isOwner(user);
  const inward = await prisma.inward.findUnique({
    where: { id: Number(id) || 0 },
    include: {
      merchant: true, createdBy: { select: { name: true } },
      items: { orderBy: { id: "asc" }, include: { rack: { select: { code: true } }, millRef: owner } },
    },
  });
  if (!inward) notFound();
  const codes = inward.items.map((i) => i.code).join(",");
  return (
    <div>
      <PageHead icon={<IconInward className="h-8 w-8" />} title={`Delivery ${inward.invoiceNo}`} tone="bg-inw" lang={lang}>
        <Link href={`/labels/print?codes=${codes}`} className="btn border-white bg-white text-inw"><IconPrinter /> Print all {inward.items.length} labels</Link>
      </PageHead>
      {sp.new && (
        <Notice kind="ok">✓ {inward.items.length} rolls saved with new codes. Print the labels and stick one on each roll, then put them in racks.</Notice>
      )}
      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <Fact k="Merchant" v={inward.merchant.name} />
        <Fact k="Invoice no." v={inward.invoiceNo} />
        <Fact k="Inward date" v={fmtDate(inward.inwardDate)} />
        <Fact k="Entered by" v={inward.createdBy.name} />
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead>
            <tr>
              <th>Our code</th><th>{t("category")}</th><th className="num">{t("count")}</th><th className="num">Mill m</th><th className="num">Usable m</th><th className="num">{t("metersLeft")}</th><th>{t("status")}</th><th>{t("rack")}</th>
              {owner && <th className="bg-amber-50">Mill material / roll / batch (owner and partners only)</th>}
            </tr>
          </thead>
          <tbody>
            {inward.items.map((i) => (
              <tr key={i.id}>
                <td className="text-lg"><Code code={i.code} /></td>
                <td className="font-bold">{i.category}</td>
                <td className="num">{i.count ?? "—"}</td>
                <td className="num text-slate-500">{mtr(i.millCm)}</td>
                <td className="num">{mtr(i.usableCm)}</td>
                <td className="num font-bold">{mtr(i.leftCm)}</td>
                <td><StatusPill s={i.status} lang={lang} /></td>
                <td className="code">{i.rack?.code ?? "—"}</td>
                {owner && <td className="bg-amber-50/50 font-mono text-sm">{[i.millRef?.materialNo, i.millRef?.rollNo, i.millRef?.batchNo].map((x) => x || "—").join(" / ")}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4"><Link href={`/put-away`} className="btn btn-lg bg-put border-put text-white">Put these rolls in racks →</Link></div>
    </div>
  );
}

function Fact({ k, v }: { k: string; v: string }) {
  return <div className="card card-pad"><div className="text-sm font-bold text-slate-500">{k}</div><div className="text-xl font-extrabold">{v}</div></div>;
}
