import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { stockWhere } from "@/lib/stockQuery";
import { csvResponse } from "@/lib/csv";
import { m } from "@/lib/meters";
import { istDay } from "@/lib/dates";

/** Stock list for Excel. Mill numbers only for the owner, and only when asked (?mill=1). */
export async function GET(req: NextRequest) {
  const u = await getSession();
  if (!u || u.role === "STAFF") return NextResponse.json({ error: "Owner or supervisor only" }, { status: 403 });
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const withMill = u.role === "OWNER" && sp.mill === "1";
  const items = await prisma.item.findMany({ where: stockWhere(sp, u.role === "OWNER"), include: { rack: { select: { code: true } }, millRef: withMill }, orderBy: { code: "asc" }, take: 50000 });
  const head = ["Code", "Kind", "Category", "Count", "Construction", "Finish", "Remark", "Usable m", "Left m", "Status", "Rack", "Sent to", "Reference", "Came in"];
  if (withMill) head.push("Material no.", "Mill roll no.", "Batch no.");
  const rows = items.map((i) => {
    const r: (string | number | null)[] = [i.code, i.kind, i.category, i.count, i.construction, i.finish, i.remark, m(i.usableCm), m(i.leftCm), i.status, i.rack?.code ?? "", i.destination, i.destRef, istDay(i.createdAt)];
    if (withMill) r.push(i.millRef?.materialNo ?? "", i.millRef?.rollNo ?? "", i.millRef?.batchNo ?? "");
    return r;
  });
  return csvResponse(`stock-${istDay()}.csv`, [head, ...rows]);
}
