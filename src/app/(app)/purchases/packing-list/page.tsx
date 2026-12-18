import Link from "next/link";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { PackingListImport } from "@/components/PackingListImport";

export const metadata = { title: "Packing list import" };

export default async function PackingListPage() {
  const [racks, materialTypes, suppliers, articles] = await Promise.all([
    prisma.rack.findMany({ orderBy: { rackNo: "asc" }, select: { id: true, rackNo: true } }),
    prisma.materialType.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.party.findMany({ where: { type: { in: ["SUPPLIER", "BOTH"] } }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.article.findMany({ where: { active: true }, orderBy: { articleNo: "asc" }, select: { id: true, articleNo: true, name: true } }),
  ]);
  return (
    <>
      <PageHeader title="Packing list import" subtitle="Upload the mill's packing list or delivery note. Every bill in it becomes a purchase, with each roll on a rack."
        actions={<Link href="/purchases/new" className="btn">Enter a bill by hand</Link>} />
      <PackingListImport racks={racks} materialTypes={materialTypes} suppliers={suppliers}
        articles={articles.map((a) => ({ id: a.id, label: `${a.articleNo} · ${a.name}` }))} />
    </>
  );
}
