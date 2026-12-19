import type { Prisma, ItemStatus, ItemKind } from "@prisma/client";
import { parseScan } from "./codes";
import { toCm } from "./meters";

export type StockFilter = { q?: string; kind?: string; status?: string; category?: string; rack?: string; min?: string };

const IN_GODOWN: ItemStatus[] = ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "RETURNED", "DAMAGED"];
const KINDS = ["ROLL", "SUITING", "TAGA", "THAAN", "CUT"];
const STATUSES = ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "SENT", "RETURNED", "DAMAGED", "FINISHED"];

/** Search by our code (or its start), or by the mill's material no. without showing it. */
export function stockWhere(f: StockFilter): Prisma.ItemWhereInput {
  const and: Prisma.ItemWhereInput[] = [];
  const q = f.q?.trim();
  if (q) {
    const p = parseScan(q);
    const code = p.type === "item" ? p.code : q.toUpperCase();
    and.push({ OR: [{ code: { startsWith: code } }, { parent: { millRef: { materialNo: { equals: q, mode: "insensitive" } } } }, { millRef: { materialNo: { equals: q, mode: "insensitive" } } }] });
  }
  if (f.kind && KINDS.includes(f.kind)) and.push({ kind: f.kind as ItemKind });
  if (f.status === "all") {
    /* everything */
  } else if (f.status && STATUSES.includes(f.status)) and.push({ status: f.status as ItemStatus });
  else and.push({ status: { in: IN_GODOWN } });
  if (f.category) and.push({ category: f.category });
  if (f.rack) and.push({ rack: { code: f.rack } });
  const min = toCm(f.min);
  if (min) and.push({ leftCm: { gte: min } });
  return { AND: and };
}
