import Papa from "papaparse";
import ExcelJS from "exceljs";
import * as XLSX from "xlsx";

/** A sheet as plain text cells, rows top to bottom. */
export type Grid = string[][];

const MAX_ROWS = 50000;

/**
 * Read the first sheet of a mill report as a grid, keeping its layout (title blocks,
 * repeated headers, subtotal rows). Takes .xls (old Excel), .xlsx, .csv and tab-separated .txt.
 */
export async function readGrid(fileName: string, buf: Buffer): Promise<Grid> {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".xlsx")) return xlsxGrid(buf);
  if (lower.endsWith(".xls")) return xlsGrid(buf);
  const text = buf.toString("utf8").replace(/^\uFEFF/, "");
  // Old "xls" exports from mill software are often really HTML or tab-separated text.
  if (/^\s*<(html|table|!doctype)/i.test(text)) return xlsGrid(buf);
  const res = Papa.parse<string[]>(text, { header: false, skipEmptyLines: false, delimitersToGuess: ["\t", ",", ";", "|"] });
  return res.data.slice(0, MAX_ROWS).map((r) => r.map((c) => (c ?? "").toString().trim()));
}

function xlsGrid(buf: Buffer): Grid {
  const wb = XLSX.read(buf, { type: "buffer", cellDates: true, dense: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) throw new Error("This workbook has no sheets");
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: "", blankrows: true, dateNF: "yyyy-mm-dd" });
  return rows.slice(0, MAX_ROWS).map((r) => r.map((c) => (c ?? "").toString().trim()));
}

async function xlsxGrid(buf: Buffer): Promise<Grid> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("This workbook has no sheets");
  const out: Grid = [];
  for (let i = 1; i <= Math.min(ws.rowCount, MAX_ROWS); i++) {
    const vals = ws.getRow(i).values as unknown[];
    const row: string[] = [];
    for (let j = 1; j < vals.length; j++) row.push(cellText(vals[j]).trim());
    out.push(row);
  }
  return out;
}

function cellText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as { text?: string; result?: unknown; richText?: { text: string }[] };
    if (o.richText) return o.richText.map((r) => r.text).join("");
    if (o.text !== undefined) return String(o.text);
    if (o.result !== undefined) return cellText(o.result);
  }
  return String(v);
}
