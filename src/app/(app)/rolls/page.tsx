import Link from "next/link";
import type { Prisma, RollStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { num } from "@/lib/decimal";
import { fmtM } from "@/lib/format";
import { Alert, Card, PageHeader, Stat } from "@/components/ui";
import { RollTable } from "@/components/RollTable";

export const metadata = { title: "Rolls" };
const PAGE = 100;

export default async function RollsPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; rackId?: string; grade?: string; page?: string; error?: string; notice?: string }>;
}) {
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const status = (["IN_STOCK", "CUT", "FINISHED", "ALL"].includes(sp.status ?? "") ? sp.status : "OPEN") as RollStatus | "ALL" | "OPEN";
  const page = Math.max(1, Number(sp.page) || 1);
  const where: Prisma.RollWhereInput = {
    ...(status === "OPEN" ? { status: { in: ["IN_STOCK", "CUT"] } } : status === "ALL" ? {} : { status }),
    ...(sp.rackId ? { rackId: Number(sp.rackId) } : {}),
    ...(sp.grade ? { grade: sp.grade } : {}),
    ...(q ? {
      OR: [
        { rollNo: { contains: q, mode: "insensitive" } }, { lotNo: { contains: q, mode: "insensitive" } },
        { article: { articleNo: { contains: q, mode: "insensitive" } } }, { article: { name: { contains: q, mode: "insensitive" } } },
        { article: { supplierCode: { contains: q, mode: "insensitive" } } },
      ],
    } : {}),
  };
  const [rolls, count, racks, grades, open] = await Promise.all([
    prisma.roll.findMany({ where, include: { rack: true, article: true, supplier: true }, orderBy: [{ receivedAt: "desc" }, { id: "asc" }], skip: (page - 1) * PAGE, take: PAGE }),
    prisma.roll.count({ where }),
    prisma.rack.findMany({ orderBy: { rackNo: "asc" } }),
    prisma.roll.findMany({ where: { grade: { not: null } }, distinct: ["grade"], select: { grade: true }, orderBy: { grade: "asc" } }),
    prisma.roll.groupBy({ by: ["status"], where: { status: { in: ["IN_STOCK", "CUT"] } }, _count: true, _sum: { meters: true } }),
  ]);
  const full = open.find((o) => o.status === "IN_STOCK");
  const cut = open.find((o) => o.status === "CUT");
  const qs = (p: Record<string, string | number | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status: sp.status, rackId: sp.rackId, grade: sp.grade, ...p })) if (v !== undefined && v !== "") u.set(k, String(v));
    return `/rolls?${u}`;
  };
  const back = qs({ page: page > 1 ? page : undefined });
  return (
    <>
      <PageHeader title="Rolls" subtitle="Every roll from the mill, with its lot, grade and rack"
        actions={<Link href="/purchases/packing-list" className="btn btn-primary">Import packing list</Link>} />
      <Alert error={sp.error} notice={sp.notice} />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Full rolls" value={full?._count ?? 0} hint={fmtM(num(full?._sum.meters))} />
        <Stat label="Cut rolls" value={cut?._count ?? 0} hint="Meters left are on the rack page" />
        <Stat label="Matching this search" value={count} />
      </div>
      <Card pad={false}>
        <form className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4">
          <label className="block"><span className="label">Roll, lot or design</span><input name="q" defaultValue={q} className="input" placeholder="FSTZ038845" /></label>
          <label className="block"><span className="label">Status</span>
            <select name="status" defaultValue={status} className="input">
              <option value="OPEN">In stock (full or cut)</option><option value="IN_STOCK">Full rolls</option><option value="CUT">Cut</option>
              <option value="FINISHED">Finished</option><option value="ALL">All</option>
            </select>
          </label>
          <label className="block"><span className="label">Rack</span>
            <select name="rackId" defaultValue={sp.rackId ?? ""} className="input"><option value="">All racks</option>{racks.map((r) => <option key={r.id} value={r.id}>{r.rackNo}</option>)}</select>
          </label>
          <label className="block"><span className="label">Grade</span>
            <select name="grade" defaultValue={sp.grade ?? ""} className="input"><option value="">All</option>{grades.map((g) => <option key={g.grade} value={g.grade!}>{g.grade}</option>)}</select>
          </label>
          <button className="btn">Search</button>
        </form>
        <RollTable rolls={rolls} racks={racks} back={back} />
        {count > PAGE && (
          <div className="flex justify-between p-4 text-sm">
            {page > 1 ? <Link className="link" href={qs({ page: page - 1 })}>← Newer</Link> : <span />}
            <span className="text-slate-500">Page {page} of {Math.ceil(count / PAGE)}</span>
            {page * PAGE < count ? <Link className="link" href={qs({ page: page + 1 })}>Older →</Link> : <span />}
          </div>
        )}
      </Card>
    </>
  );
}
