import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { parseRange } from "@/lib/dates";
import { buildReport, REPORTS, toCsv, type ReportKey } from "@/lib/reports";

export async function GET(req: Request, { params }: { params: Promise<{ report: string }> }) {
  const user = await getSession();
  if (!user || user.role !== "OWNER") return NextResponse.json({ error: "Only the owner can export reports" }, { status: 403 });
  const { report } = await params;
  if (!(report in REPORTS)) return NextResponse.json({ error: "Unknown report" }, { status: 404 });
  const url = new URL(req.url);
  const { start, end } = parseRange(url.searchParams.get("from") ?? undefined, url.searchParams.get("to") ?? undefined, 30);
  const rep = await buildReport(report as ReportKey, start, end);
  const stamp = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  return new NextResponse("\uFEFF" + toCsv(rep), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${report}-${stamp}.csv"` },
  });
}
