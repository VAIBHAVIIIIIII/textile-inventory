import type { Grid } from "./grid";

/**
 * Our own Excel format for a delivery (the client asked for a fixed one). One row per roll.
 * Bill no., merchant and date can be on every row or only the first.
 */
export const TEMPLATE_COLUMNS = [
  { key: "billNo", head: "Bill No", width: 16, note: "The merchant's invoice or bill number. Needed." },
  { key: "merchant", head: "Merchant", width: 28, note: "Who sent the rolls. Needed." },
  { key: "date", head: "Date (DD-MM-YYYY)", width: 18, note: "The day the rolls came in. Leave empty for today." },
  { key: "cloth", head: "Cloth", width: 12, note: "Shirting or Suiting. Empty means Shirting." },
  { key: "ourRollNo", head: "Our Roll No", width: 14, note: "Your own roll number. Leave empty and the app gives the next number." },
  { key: "materialNo", head: "Material No", width: 16, note: "The mill's material or design number." },
  { key: "rollNo", head: "Mill Roll No", width: 14, note: "The mill's roll number, if there is one." },
  { key: "batchNo", head: "Batch / Lot No", width: 16, note: "The mill's batch or lot number." },
  { key: "category", head: "Category", width: 14, note: "One of your categories. Needed." },
  { key: "count", head: "Count", width: 10, note: "A whole number, if known." },
  { key: "meters", head: "Meters", width: 12, note: "Meters as the mill wrote them, like 100 or 98.5. Needed." },
  { key: "construction", head: "Construction", width: 16, note: "Optional." },
  { key: "finish", head: "Finish", width: 16, note: "Optional." },
  { key: "remark", head: "Remark", width: 24, note: "Optional." },
] as const;

type Key = (typeof TEMPLATE_COLUMNS)[number]["key"];
export type TemplateRow = { cloth: "ROLL" | "SUITING"; ourRollNo: string; materialNo: string; rollNo: string; batchNo: string; category: string; count: string; meters: string; construction: string; finish: string; remark: string };
export type TemplateDoc = { invoiceNo: string; merchantName: string | null; date: string | null; rows: TemplateRow[]; warnings: string[] };

const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, "");

/** The template's header row, if this grid is in our format. */
function findHeader(grid: Grid) {
  for (let i = 0; i < Math.min(grid.length, 15); i++) {
    const cells = grid[i].map(norm);
    const col: Partial<Record<Key, number>> = {};
    for (const c of TEMPLATE_COLUMNS) {
      const j = cells.indexOf(norm(c.head));
      if (j >= 0) col[c.key] = j;
    }
    if (col.meters !== undefined && col.category !== undefined && col.billNo !== undefined) return { row: i, col };
  }
  return null;
}

/** DD-MM-YYYY, DD/MM/YYYY or YYYY-MM-DD to YYYY-MM-DD. */
function isoDate(s: string): string | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/** Read a filled template. Returns null when the grid is not in our format. */
export function parseTemplate(grid: Grid): TemplateDoc[] | null {
  const h = findHeader(grid);
  if (!h) return null;
  const get = (r: string[], k: Key) => (h.col[k] !== undefined ? (r[h.col[k]!] ?? "").trim() : "");
  const docs = new Map<string, TemplateDoc>();
  let bill = "", merchant = "", date = "";
  for (const r of grid.slice(h.row + 1)) {
    if (!r.some((c) => c && c.trim())) continue;
    bill = get(r, "billNo") || bill;
    merchant = get(r, "merchant") || merchant;
    date = get(r, "date") || date;
    const meters = get(r, "meters").replace(/[^\d.]/g, "");
    if (!meters || !(Number(meters) > 0)) continue;
    const key = `${bill}|${merchant}`;
    if (!docs.has(key)) docs.set(key, { invoiceNo: bill, merchantName: merchant || null, date: date ? isoDate(date) : null, rows: [], warnings: [] });
    const d = docs.get(key)!;
    d.rows.push({
      cloth: /^s(uit|ui|$)/i.test(get(r, "cloth")) ? "SUITING" : "ROLL",
      ourRollNo: get(r, "ourRollNo"), materialNo: get(r, "materialNo"), rollNo: get(r, "rollNo"), batchNo: get(r, "batchNo"),
      category: get(r, "category").toUpperCase(), count: get(r, "count").replace(/\D/g, ""), meters,
      construction: get(r, "construction"), finish: get(r, "finish"), remark: get(r, "remark"),
    });
  }
  for (const d of docs.values()) {
    if (!d.invoiceNo) d.warnings.push("Fill in the Bill No column");
    if (!d.merchantName) d.warnings.push("Fill in the Merchant column");
  }
  return [...docs.values()];
}
