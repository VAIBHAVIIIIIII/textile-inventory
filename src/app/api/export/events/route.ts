import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { csvResponse } from "@/lib/csv";
import { m } from "@/lib/meters";
import { dayRange, istDay, fmtDateTime } from "@/lib/dates";
import { EVENT_WORD } from "@/lib/eventWords";

/** Every event in a date range, for Excel. No mill numbers. */
export async function GET(req: NextRequest) {
  const u = await getSession();
  if (!u || u.role === "STAFF") return NextResponse.json({ error: "Owner or supervisor only" }, { status: 403 });
  const from = req.nextUrl.searchParams.get("from") || istDay();
  const to = req.nextUrl.searchParams.get("to") || from;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return NextResponse.json({ error: "Bad date" }, { status: 400 });
  const { start, end } = dayRange(from, to);
  const events = await prisma.event.findMany({
    where: { at: { gte: start, lt: end } },
    include: { item: { select: { code: true, category: true } }, user: { select: { name: true } }, fromRack: { select: { code: true } }, toRack: { select: { code: true } } },
    orderBy: { at: "asc" },
  });
  const rows = events.map((e) => [
    fmtDateTime(e.at), e.user.name, e.item?.code ?? "", e.item?.category ?? "", EVENT_WORD[e.type].text, e.cm !== null ? m(e.cm) : "",
    e.fromRack?.code ?? "", e.toRack?.code ?? "", e.destination ?? "", e.reference ?? "", e.childCode ?? "", e.warning ? "Yes" : "", e.note ?? "",
  ]);
  return csvResponse(`events-${from}${to !== from ? `-to-${to}` : ""}.csv`, [
    ["Time", "Staff", "Code", "Category", "Action", "Meters", "From location", "To location", "Destination", "Reference", "Piece made", "Problem", "Note"], ...rows,
  ]);
}
