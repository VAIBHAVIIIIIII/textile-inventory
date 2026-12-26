import type { Prisma, ItemStatus, ItemKind } from "@prisma/client";
import { parseScan } from "./codes";
import { toCm } from "./meters";
import type { Settings } from "./settings";

export type StockFilter = { q?: string; kind?: string; status?: string; category?: string; rack?: string; min?: string; cloth?: string };

const IN_GODOWN: ItemStatus[] = ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "RETURNED", "DAMAGED"];
const KINDS = ["ROLL", "SUITING", "TAGA", "THAAN", "CUT"];
const STATUSES = ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "SENT", "RETURNED", "DAMAGED", "FINISHED"];

/** The client's status list (Dec 26), in his order, then a few more. Warehouses come from Settings. */
/** Her list (Dec 26): open area, racks, dispatch, retail, godown 2, online, discard, and all. */
export function statusOptions(s: Settings): [string, string][] {
  const label = (k: string, fallback: string) => s.destinations.find((d) => d.key === k)?.label ?? fallback;
  return [
    ["", "All stock"],
    ["open", "Open area"],
    ["racks", "Racks"],
    ["delivery", "Ready for dispatch"],
    ["sent:dispatch", label("dispatch", "Dispatch")],
    ["sent:retail", label("retail", "Retail")],
    ...s.destinations.filter((d) => d.store).map((d) => [`store:${d.key}`, d.label] as [string, string]),
    ["sent:online", label("online", "Online")],
    ["sent:discard", label("discard", "Discard")],
    ["sent:sample", label("sample", "Sample")],
    ["sent:other", label("other", "Other")],
    ["RECEIVED", "No location yet"],
    ["OUT_OF_RACK", "Taken out"],
    ["DAMAGED", "Damaged"],
    ["FINISHED", "Finished (used up)"],
    ["all", "Everything, sold and used up too"],
  ];
}

/**
 * Search by our code (or its start). Only the owner (and partners, who log in as owner) can also
 * search by the mill's material no., so staff can't link a mill number to our code.
 * "*" shows all stock in hand, whatever the other filters say.
 */
export function stockWhere(f: StockFilter, withMill = false): Prisma.ItemWhereInput {
  const q = f.q?.trim();
  if (q === "*") return { status: { in: IN_GODOWN } };
  const upper = q?.toUpperCase() ?? "";
  const and: Prisma.ItemWhereInput[] = [];
  if (q) {
    const p = parseScan(q);
    const code = p.type === "item" ? p.code : q.toUpperCase();
    and.push({
      OR: [
        { code: { startsWith: code } },
        // Our roll no. (everyone), and the pieces cut from it (1042-01).
        { rollNo: upper },
        { rollNo: { startsWith: `${upper}-` } },
        ...(withMill
          ? [
              { parent: { millRef: { materialNo: { equals: q, mode: "insensitive" as const } } } },
              { millRef: { materialNo: { equals: q, mode: "insensitive" as const } } },
              { millRef: { rollNo: { equals: q, mode: "insensitive" as const } } },
            ]
          : []),
      ],
    });
  }
  if (f.kind && KINDS.includes(f.kind)) and.push({ kind: f.kind as ItemKind });
  // Suiting and shirting are told apart by the code: S for suiting, R for shirting and its pieces.
  if (f.cloth === "shirting") and.push({ code: { startsWith: "R" } });
  if (f.cloth === "suiting") and.push({ code: { startsWith: "S" } });
  const st = f.status ?? "";
  if (st === "all") {
    /* everything */
  } else if (st === "warehouse") {
    and.push({ status: { in: ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "RETURNED", "DAMAGED"] } }, { OR: [{ rackId: null }, { rack: { name: null } }] });
  } else if (st === "racks") {
    and.push({ status: { in: ["IN_RACK", "DAMAGED"] } }, { rack: { name: null } });
  } else if (st === "delivery") {
    and.push({ status: { in: IN_GODOWN } }, { delivery: { status: "OPEN" } });
  } else if (st === "open") {
    and.push({ status: { in: ["IN_RACK", "DAMAGED"] } }, { rack: { name: { not: null } } });
  } else if (st.startsWith("store:")) {
    const key = st.slice(6);
    and.push({ status: "AT_VADGAON" }, key === "vadgaon" ? { OR: [{ destination: "vadgaon" }, { destination: null }] } : { destination: key });
  } else if (st.startsWith("sent:")) {
    and.push({ status: "SENT", destination: st.slice(5) });
  } else if (STATUSES.includes(st)) and.push({ status: st as ItemStatus });
  else and.push({ status: { in: IN_GODOWN } });
  if (f.category) and.push({ category: f.category });
  if (f.rack) and.push({ rack: { code: f.rack } });
  const min = toCm(f.min);
  if (min) and.push({ leftCm: { gte: min } });
  return { AND: and };
}

/** Where a piece is, in one short phrase: its location, the warehouse, or where it was sent. */
export function whereLabel(i: { status: ItemStatus; destination: string | null; rack: { code: string; name?: string | null } | null }, s: Settings) {
  const label = (k: string | null) => (k ? s.destinations.find((d) => d.key === k)?.label ?? k : "");
  if (i.status === "AT_VADGAON") return label(i.destination ?? "vadgaon");
  if (i.status === "SENT") return label(i.destination);
  return i.rack?.code ?? "";
}

/** The mill's roll no. of a piece's first roll (owner only). */
export const millInclude = {
  millRef: { select: { rollNo: true, materialNo: true } },
  parent: { select: { millRef: { select: { rollNo: true, materialNo: true } }, parent: { select: { millRef: { select: { rollNo: true, materialNo: true } }, parent: { select: { millRef: { select: { rollNo: true, materialNo: true } } } } } } } },
} as const;
type MillNode = { millRef?: { rollNo: string | null; materialNo: string | null } | null; parent?: MillNode | null };
export function rootMill(i: MillNode): { rollNo: string | null; materialNo: string | null } | null {
  let n: MillNode | null | undefined = i;
  while (n) {
    if (n.millRef) return n.millRef;
    n = n.parent;
  }
  return null;
}
