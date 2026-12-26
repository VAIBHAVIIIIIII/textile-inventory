import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { TEMPLATE_COLUMNS } from "@/lib/purchases/template";

/** The fixed Excel format for a delivery: fill one row per roll, then import it on New rolls. */
export async function GET(req: Request) {
  if (!(await getSession())) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const s = await getSettings();
  if (new URL(req.url).searchParams.get("format") === "csv") {
    // A sample CSV with the same columns and two made-up rows, for anyone who prefers CSV.
    const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const ex: Record<string, string>[] = [
      { billNo: "INV-1001", merchant: "Example Mills", date: "26-12-2026", cloth: "Shirting", ourRollNo: "", materialNo: "M-2201", rollNo: "101", batchNo: "L-01", category: s.categories[0], count: "40", meters: "100", construction: "132 x 72", finish: "Mercerised", remark: "Example row, delete it" },
      { cloth: "Suiting", ourRollNo: "", materialNo: "M-3301", rollNo: "", batchNo: "", category: s.categories[1] ?? s.categories[0], count: "", meters: "48.5", remark: "Example row, delete it" },
    ];
    const lines = [TEMPLATE_COLUMNS.map((c) => esc(c.head)).join(","), ...ex.map((e) => TEMPLATE_COLUMNS.map((c) => esc(e[c.key] ?? "")).join(","))];
    return new NextResponse("\ufeff" + lines.join("\r\n") + "\r\n", {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="rollcall-new-rolls-sample.csv"' },
    });
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Rolls", { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = TEMPLATE_COLUMNS.map((c) => ({ header: c.head, key: c.key, width: c.width }));
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B1220" } };
  head.height = 22;
  TEMPLATE_COLUMNS.forEach((c, i) => { head.getCell(i + 1).note = c.note; });
  // Two made-up example rows; delete them before importing.
  ws.addRow({ billNo: "INV-1001", merchant: "Example Mills", date: "26-12-2026", cloth: "Shirting", ourRollNo: "", materialNo: "M-2201", rollNo: "101", batchNo: "L-01", category: s.categories[0], count: 40, meters: 100, construction: "132 x 72", finish: "Mercerised", remark: "Example row, delete it" });
  ws.addRow({ cloth: "Suiting", ourRollNo: "", materialNo: "M-2201", rollNo: "102", batchNo: "L-01", category: s.categories[0], count: 40, meters: 98.5, remark: "Example row, delete it" });
  const catCol = TEMPLATE_COLUMNS.findIndex((c) => c.key === "category") + 1;
  const clothCol = TEMPLATE_COLUMNS.findIndex((c) => c.key === "cloth") + 1;
  for (let r = 2; r <= 500; r++) {
    ws.getCell(r, catCol).dataValidation = { type: "list", allowBlank: true, formulae: [`"${s.categories.join(",")}"`] };
    ws.getCell(r, clothCol).dataValidation = { type: "list", allowBlank: true, formulae: ['"Shirting,Suiting"'] };
  }
  const help = wb.addWorksheet("How to fill");
  help.columns = [{ header: "Column", width: 22 }, { header: "What to write", width: 70 }];
  help.getRow(1).font = { bold: true };
  TEMPLATE_COLUMNS.forEach((c) => help.addRow([c.head, c.note]));
  help.addRow([]);
  help.addRow(["", "One row per roll. Bill No, Merchant and Date can be on the first row only."]);
  help.addRow(["", "Save the file, then on New rolls press Import XLS / CSV and choose it."]);
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="rollcall-new-rolls-template.xlsx"',
    },
  });
}
