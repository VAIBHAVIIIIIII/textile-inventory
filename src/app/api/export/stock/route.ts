import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { stockWhere, whereLabel, millInclude, rootMill } from "@/lib/stockQuery";
import { clientWords, translate } from "@/lib/i18n";
import { m } from "@/lib/meters";
import { istDay } from "@/lib/dates";

/** Stock list as an Excel file, with the header row frozen. Mill numbers only for the owner. */
export async function GET(req: NextRequest) {
  const u = await getSession();
  if (!u) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sp = Object.fromEntries(req.nextUrl.searchParams);
  const owner = u.role === "OWNER";
  const s = await getSettings();
  const items = await prisma.item.findMany({
    where: stockWhere(sp, owner),
    include: { rack: { select: { code: true, name: true } }, ...(owner ? millInclude : {}) },
    orderBy: { code: "asc" }, take: 50000,
  });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Stock", { views: [{ state: "frozen", ySplit: 1 }] });
  const cols: { header: string; key: string; width: number }[] = [
    { header: "Unique no", key: "code", width: 16 },
    { header: "Roll no.", key: "rollNo", width: 10 },
    { header: "Meters", key: "meters", width: 10 },
    { header: "Location", key: "where", width: 22 },
    ...(owner ? [{ header: "Mill roll no.", key: "millRollNo", width: 14 }, { header: "Material no.", key: "materialNo", width: 14 }] : []),
    { header: "Form", key: "kind", width: 13 },
    { header: "Status", key: "status", width: 16 },
    { header: "Category", key: "category", width: 10 },
    { header: "Count", key: "count", width: 8 },
    { header: "Construction", key: "construction", width: 14 },
    { header: "Finish", key: "finish", width: 14 },
    { header: "Remark", key: "remark", width: 22 },
    { header: "Reference", key: "ref", width: 20 },
    { header: "Came in", key: "cameIn", width: 12 },
  ];
  ws.columns = cols;
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B1220" } };
  for (const i of items) {
    const mill = owner ? rootMill(i as never) : null;
    ws.addRow({
      code: i.code, rollNo: i.rollNo ?? "", millRollNo: mill?.rollNo ?? "", materialNo: mill?.materialNo ?? "", meters: Number(m(i.leftCm)),
      kind: clientWords(translate("en", `k_${i.kind}`)), status: clientWords(translate("en", `st_${i.status}`)), where: whereLabel(i, s),
      category: i.category, count: i.count ?? "", construction: i.construction ?? "", finish: i.finish ?? "", remark: i.remark ?? "",
      ref: i.destRef ?? "", cameIn: istDay(i.createdAt),
    });
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="stock-${istDay()}.xlsx"`,
    },
  });
}
