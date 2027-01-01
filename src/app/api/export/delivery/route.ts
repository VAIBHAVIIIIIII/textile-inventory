import ExcelJS from "exceljs";
import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { packingList } from "@/lib/services/delivery";
import { m } from "@/lib/meters";
import { istDay } from "@/lib/dates";

/** A delivery's packing list as Excel: unique no., roll no., meters, category. */
export async function GET(req: NextRequest) {
  const u = await getSession();
  if (!u) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const owner = u.role === "OWNER";
  const d = await packingList(req.nextUrl.searchParams.get("no") ?? "");
  if (!d) return NextResponse.json({ error: "No such delivery" }, { status: 404 });
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Packing list", { views: [{ state: "frozen", ySplit: 5 }] });
  ws.addRow(["Delivery no.", d.deliveryNo]);
  ws.addRow(["Customer", d.customer ? `${d.customer.name} (${d.customer.customerNo})` : "", "", ...(owner ? ["Phone", d.customer?.phone ?? ""] : [])]);
  ws.addRow(["Date", istDay(d.dispatchedAt ?? d.createdAt), "", "Dispatch type", d.dispatchType ?? ""]);
  ws.addRow([]);
  const head = ws.addRow(["#", "Unique no", "Roll no.", "Meters", "Category"]);
  head.font = { bold: true };
  d.items.forEach((i, n) => ws.addRow([n + 1, i.code, i.rollNo ?? "", Number(m(i.leftCm)), i.category]));
  ws.addRow(["", `${d.items.length} pieces`, "", Number(m(d.items.reduce((a, i) => a + i.leftCm, 0))), ""]).font = { bold: true };
  ws.columns.forEach((c, i) => { c.width = [6, 18, 12, 10, 12][i] ?? 12; });
  if (d.notes.length) {
    ws.addRow([]);
    ws.addRow(["Comments"]).font = { bold: true };
    for (const n of d.notes) ws.addRow([istDay(n.at), n.text, n.user.name]);
  }
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as ArrayBuffer, {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="packing-list-${d.deliveryNo}.xlsx"` },
  });
}
