import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { m } from "@/lib/meters";
import { CHANNELS, monthRange, salesReport, type Channel } from "@/lib/reports";

export async function GET(req: NextRequest) {
  if (!(await getSession())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const sp = req.nextUrl.searchParams;
  const ch = ((CHANNELS as readonly string[]).includes(sp.get("ch") ?? "") ? sp.get("ch") : "dispatch") as Channel;
  const def = monthRange();
  const from = sp.get("from") || def.from, to = sp.get("to") || def.to;
  const r = await salesReport(ch, from, to, sp.get("q") ?? undefined);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(ch, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = [
    { header: "Date", key: "day", width: 12 }, { header: "Unique no", key: "code", width: 18 }, { header: "Roll no.", key: "rollNo", width: 10 },
    { header: "Meters", key: "meters", width: 10 }, { header: "Category", key: "category", width: 10 }, { header: "Customer", key: "customer", width: 26 },
    { header: "Site / type", key: "platform", width: 14 }, { header: "Reference", key: "reference", width: 24 },
  ];
  ws.getRow(1).font = { bold: true };
  for (const l of r.lines) ws.addRow({ day: l.day, code: l.code, rollNo: l.rollNo ?? "", meters: Number(m(l.cm)), category: l.category, customer: l.customer ?? "", platform: l.platform ?? "", reference: l.reference });
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${ch}-${from}-to-${to}.xlsx"` },
  });
}
