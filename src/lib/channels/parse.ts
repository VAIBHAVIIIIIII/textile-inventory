import Papa from "papaparse";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";
import type { ChannelOrderStatus } from "@prisma/client";

export type ParsedFile = { headers: string[]; rows: Record<string, string>[] };

const MAX_ROWS = 20000;

/** Read a CSV, tab-separated .txt (Amazon) or .xlsx report into header-keyed rows. */
export async function parseReport(fileName: string, buf: Buffer): Promise<ParsedFile> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx")) return parseXlsx(buf);
  if (lower.endsWith(".xls")) return parseXls(buf);
  const text = buf.toString("utf8").replace(/^\uFEFF/, "");
  const res = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
    delimitersToGuess: ["\t", ",", ";", "|"],
  });
  const headers = (res.meta.fields ?? []).filter(Boolean);
  if (!headers.length) throw new Error("Couldn't find a header row in this file");
  return { headers, rows: res.data.slice(0, MAX_ROWS).map((r) => clean(r, headers)) };
}

function parseXls(buf: Buffer): ParsedFile {
  const wb = XLSX.read(buf, { type: "buffer", cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new Error("This workbook has no sheets");
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: "" });
  const h = grid.findIndex((r) => r.filter((c) => String(c).trim()).length >= 3);
  if (h < 0) throw new Error("Couldn't find a header row in this file");
  const headers = grid[h].map((c) => String(c).trim());
  const rows = grid.slice(h + 1, h + 1 + MAX_ROWS)
    .filter((r) => r.some((c) => String(c).trim()))
    .map((r) => Object.fromEntries(headers.filter(Boolean).map((k) => [k, String(r[headers.indexOf(k)] ?? "").trim()])));
  return { headers: headers.filter(Boolean), rows };
}

async function parseXlsx(buf: Buffer): Promise<ParsedFile> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("This workbook has no sheets");
  // The header is the first row with at least three filled cells.
  let headerRow = 1;
  for (let i = 1; i <= Math.min(ws.rowCount, 15); i++) {
    const filled = (ws.getRow(i).values as unknown[]).filter((v) => v !== null && v !== undefined && String(v).trim() !== "");
    if (filled.length >= 3) { headerRow = i; break; }
  }
  const headerVals = ws.getRow(headerRow).values as unknown[];
  const headers: string[] = [];
  const cols: number[] = [];
  headerVals.forEach((v, idx) => {
    const h = cellText(v).trim();
    if (h) { headers.push(h); cols.push(idx); }
  });
  const rows: Record<string, string>[] = [];
  for (let i = headerRow + 1; i <= ws.rowCount && rows.length < MAX_ROWS; i++) {
    const vals = ws.getRow(i).values as unknown[];
    const row: Record<string, string> = {};
    let any = false;
    headers.forEach((h, j) => {
      const t = cellText(vals[cols[j]]).trim();
      row[h] = t;
      if (t) any = true;
    });
    if (any) rows.push(row);
  }
  return { headers, rows };
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    const o = v as { text?: string; result?: unknown; richText?: { text: string }[] };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.text !== undefined) return String(o.text);
    if (o.result !== undefined) return cellText(o.result);
  }
  return String(v);
}

function clean(r: Record<string, string>, headers: string[]) {
  const out: Record<string, string> = {};
  for (const h of headers) out[h] = (r[h] ?? "").toString().trim();
  return out;
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** Dates in reports come as ISO, dd/mm/yyyy (Indian), dd-Mon-yyyy or Mon dd, yyyy. Times without a zone are IST. */
export function parseDate(raw: string | undefined | null): Date | null {
  if (!raw) return null;
  const s = raw.trim().replace(/\s+/g, " ");
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const dt = new Date(s);
    return isNaN(+dt) ? null : dt;
  }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return ist(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:,? (\d{1,2}):(\d{2})(?::(\d{2}))? ?(am|pm)?)?/i);
  if (m) {
    let h = +(m[4] ?? 0);
    if (m[7]?.toLowerCase() === "pm" && h < 12) h += 12;
    if (m[7]?.toLowerCase() === "am" && h === 12) h = 0;
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return ist(y, +m[2] - 1, +m[1], h, +(m[5] ?? 0), +(m[6] ?? 0));
  }
  m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ ,-]+(\d{4})/);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) return ist(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  m = s.match(/^([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{4})/);
  if (m && MONTHS[m[1].toLowerCase()] !== undefined) return ist(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
  const dt = new Date(s);
  return isNaN(+dt) ? null : dt;
}

function ist(y: number, mo: number, day: number, h = 0, mi = 0, se = 0) {
  const dt = new Date(Date.UTC(y, mo, day, h, mi, se) - 330 * 60000);
  return isNaN(+dt) ? null : dt;
}

export function normalizeStatus(raw: string | undefined | null): ChannelOrderStatus {
  const s = (raw ?? "").toLowerCase();
  if (!s) return "PENDING";
  if (s.includes("cancel")) return "CANCELLED";
  if (s.includes("rto") || s.includes("return")) return "RETURNED";
  if (s.includes("deliver")) return s.includes("undeliver") ? "SHIPPED" : "DELIVERED";
  if (s.includes("ready") || s.includes("approved") || s.includes("pending") || s.includes("unshipped")) return "PENDING";
  if (s.includes("ship") || s.includes("dispatched") || s.includes("transit")) return s.includes("unshipped") ? "PENDING" : "SHIPPED";
  return "PENDING";
}

export function isCourierReturn(raw: string | undefined | null) {
  const s = (raw ?? "").toLowerCase();
  return s.includes("rto") || s.includes("courier") || s.includes("undeliver");
}

export function parseQty(raw: string | undefined | null) {
  const n = parseInt((raw ?? "").replace(/[^\d-]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}
