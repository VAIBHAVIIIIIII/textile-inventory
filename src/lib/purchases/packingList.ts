import type { Grid } from "./grid";
import { parseDate } from "../channels/parse";
import { GSTIN_RE } from "../gst";

/**
 * Mill packing lists (delivery notes) list every roll that came on a bill: design ref,
 * lot, roll no., meters, grade and weight. A file usually holds several bills, each with
 * the mill's letterhead, the bill no. and date, a roll table, subtotal rows per design and
 * a grand total. This reads that layout without fixed column positions, so other mills'
 * lists with the same idea (Design / Quality, Lot, Roll / Than / Piece No., Mtrs / Qty) work too.
 */

export type PackedRoll = {
  designRef: string;
  lotNo: string | null;
  rollNo: string;
  meters: number;
  grade: string | null;
  netWtKg: number | null;
  grossWtKg: number | null;
  pieces: string | null;
};

export type PackingDoc = {
  supplierName: string | null;
  supplierGstin: string | null;
  invoiceNo: string;
  date: string | null; // yyyy-mm-dd (IST)
  orderNo: string | null;
  rolls: PackedRoll[];
  totalMeters: number;
  statedMeters: number | null; // the list's own grand total, to cross-check
  warnings: string[];
};

export type PackingList = { docs: PackingDoc[]; warnings: string[] };

type Col = "design" | "lot" | "roll" | "qty" | "grade" | "net" | "gross" | "pcs" | "pcLength";

const COL_ALIASES: Record<Col, RegExp> = {
  design: /^(design ?ref|design ?no\.?|design|quality|article|material ?no\.?|sort ?no\.?|item)$/,
  lot: /^(lot ?no\.?|lot|batch ?no\.?|batch)$/,
  roll: /^(roll ?no\.?|roll|than ?no\.?|piece ?no\.?|pc ?no\.?|bale ?no\.?|taka ?no\.?)$/,
  qty: /^(qty|quantity|meters?|metres?|mtrs?\.?|qty ?\(m\)|length)$/,
  grade: /^(grade|grd)$/,
  net: /^(net ?wt\.?|net ?weight|net ?wt ?\(kg\))$/,
  gross: /^(gross ?wt\.?|gross ?weight|gross ?wt ?\(kg\))$/,
  pcs: /^(pcs|pieces|no ?of ?pcs)$/,
  pcLength: /^(pc ?length|piece ?length|pcs ?length)$/,
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9()]+/g, " ").trim();

function headerMap(row: string[]): Partial<Record<Col, number>> | null {
  const map: Partial<Record<Col, number>> = {};
  row.forEach((cell, i) => {
    const n = norm(cell);
    if (!n) return;
    for (const [col, re] of Object.entries(COL_ALIASES) as [Col, RegExp][]) {
      if (map[col] === undefined && re.test(n)) { map[col] = i; break; }
    }
  });
  return map.roll !== undefined && map.qty !== undefined && map.design !== undefined ? map : null;
}

function num(s: string | undefined): number | null {
  if (s === undefined) return null;
  const t = s.replace(/[,\s]/g, "");
  if (!t || !/^-?\d*\.?\d+$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100) / 100;
}

/** The value printed after a label cell such as "Invoice No" on the same row. */
function valueAfter(row: string[], label: RegExp): string | null {
  for (let i = 0; i < row.length; i++) {
    if (label.test(norm(row[i]))) {
      const inline = row[i].split(/[:]/).slice(1).join(":").trim();
      if (inline) return inline;
      for (let j = i + 1; j < row.length; j++) if (row[j].trim()) return row[j].trim();
    }
  }
  return null;
}

const INVOICE_LABEL = /^(invoice ?no|invoice ?number|bill ?no|challan ?no|delivery ?note ?no|dn ?no)\b/;
const DATE_LABEL = /^(invoice ?date|bill ?date|challan ?date|date)$/;
const ORDER_LABEL = /^(sales ?order ?no|order ?no|po ?no|so ?no)\b/;

function isoDate(raw: string | null): string | null {
  if (!raw) return null;
  const dt = parseDate(raw);
  if (!dt) return null;
  return new Date(dt.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

export function parsePackingList(grid: Grid): PackingList {
  const docs: PackingDoc[] = [];
  const warnings: string[] = [];
  let doc: PackingDoc | null = null;
  let cols: Partial<Record<Col, number>> | null = null;
  let letterhead: string[] = []; // non-empty rows seen since the last table, newest last
  let lastTotal: number | null = null;

  const close = () => {
    if (!doc) return;
    doc.totalMeters = Math.round(doc.rolls.reduce((a, r) => a + r.meters, 0) * 100) / 100;
    doc.statedMeters = lastTotal;
    if (lastTotal !== null && Math.abs(lastTotal - doc.totalMeters) > 0.01) {
      doc.warnings.push(`The list's total says ${lastTotal} m, but its rolls add up to ${doc.totalMeters} m`);
    }
    if (!doc.rolls.length) doc.warnings.push("No rolls found under this bill");
    const seen = new Set<string>();
    for (const r of doc.rolls) {
      if (seen.has(r.rollNo)) doc.warnings.push(`Roll ${r.rollNo} is listed twice`);
      seen.add(r.rollNo);
    }
    docs.push(doc);
    doc = null;
    cols = null;
    lastTotal = null;
  };

  for (const raw of grid) {
    const row = raw.map((c) => (c ?? "").toString().trim());
    if (!row.some(Boolean)) continue;

    const invoiceNo = valueAfter(row, INVOICE_LABEL);
    if (invoiceNo) {
      close();
      // Letterhead: the first line of the block is the mill's name; a "GSTIN :" line is the mill's own.
      const first = letterhead.find((l) => /[a-z]/i.test(l) && !/^(#|sheet\b|tax|buyer|consignee|tel|gstin|p\.?o|plot)/i.test(l));
      let gstin: string | null = null;
      for (const l of letterhead) {
        const m = l.match(/^gstin(?: ?no)?\.?\s*:?\s*([0-9A-Z]{15})/i);
        if (m && GSTIN_RE.test(m[1].toUpperCase())) { gstin = m[1].toUpperCase(); break; }
      }
      doc = {
        supplierName: first?.replace(/\s+/g, " ").trim() ?? null, supplierGstin: gstin, invoiceNo,
        date: null, orderNo: null, rolls: [], totalMeters: 0, statedMeters: null, warnings: [],
      };
      letterhead = [];
      continue;
    }

    if (!doc) {
      // Before the first bill: keep the letterhead lines (first cell of each row).
      const text = row.filter(Boolean).join(" ");
      letterhead.push(text);
      continue;
    }

    if (!cols) {
      const date = valueAfter(row, DATE_LABEL);
      if (date && !doc.date) doc.date = isoDate(date);
      const order = valueAfter(row, ORDER_LABEL);
      if (order && !doc.orderNo) doc.orderNo = order;
      const h = headerMap(row);
      if (h) cols = h;
      continue;
    }

    // Inside a roll table.
    const joined = norm(row.join(" "));
    if (/\btotal\b/.test(joined) || /no of rolls/.test(joined)) {
      // Subtotal or grand total: the number right after "TOTAL" is meters.
      const t = row.findIndex((c) => norm(c) === "total");
      const v = t >= 0 ? num(row.slice(t + 1).find((c) => c !== "")) : null;
      if (v !== null) lastTotal = v;
      continue;
    }
    const rollNo = row[cols.roll!];
    const meters = num(row[cols.qty!]);
    const design = row[cols.design!];
    if (rollNo && meters !== null && design) {
      const pcs = cols.pcs !== undefined ? row[cols.pcs] : "";
      const pcLen = cols.pcLength !== undefined ? row[cols.pcLength] : "";
      doc.rolls.push({
        designRef: design, rollNo, meters,
        lotNo: cols.lot !== undefined ? row[cols.lot] || null : null,
        grade: cols.grade !== undefined ? row[cols.grade] || null : null,
        netWtKg: cols.net !== undefined ? num(row[cols.net]) : null,
        grossWtKg: cols.gross !== undefined ? num(row[cols.gross]) : null,
        pieces: pcLen && pcLen !== "0" ? pcLen : pcs && pcs !== "0" && pcs !== "1" ? `${pcs} pieces` : null,
      });
      continue;
    }
    // A letterhead line after a table means the next bill's block has started.
    letterhead.push(row.filter(Boolean).join(" "));
  }
  close();
  if (!docs.length) warnings.push("This file isn't in a format the app knows. Download the Excel template on this page, fill one row per roll and import that");
  return { docs, warnings };
}

/** Rolls of one bill grouped by design ref, in the order they appear. */
export function groupByDesign(rolls: PackedRoll[]) {
  const map = new Map<string, { designRef: string; rolls: PackedRoll[]; meters: number; lots: Set<string> }>();
  for (const r of rolls) {
    const g = map.get(r.designRef) ?? { designRef: r.designRef, rolls: [], meters: 0, lots: new Set<string>() };
    g.rolls.push(r);
    g.meters = Math.round((g.meters + r.meters) * 100) / 100;
    if (r.lotNo) g.lots.add(r.lotNo);
    map.set(r.designRef, g);
  }
  return [...map.values()].map((g) => ({ ...g, lots: [...g.lots] }));
}
