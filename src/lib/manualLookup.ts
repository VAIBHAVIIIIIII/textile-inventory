import type { ItemStatus, Prisma } from "@prisma/client";
import { MAX_DEPTH } from "./codes";
import { prisma } from "./db";
import { getSettings } from "./settings";

/** Read-only picker. The caller supplies the authenticated owner's privilege; mill identifiers
 * are never returned or searched for ordinary staff. Results remain explicit choices. */
export type ManualScope = "any" | "putAway" | "takeOut" | "cut" | "send" | "return";
export async function findManualItems(raw: string, scope: ManualScope, owner: boolean) {
  const q = raw.trim().slice(0, 100);
  if (!q) return { rows: [], limited: false };
  const active = ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "RETURNED"] as ItemStatus[];
  let filter: Prisma.ItemWhereInput = {};
  if (scope === "takeOut") filter = { status: { in: [...active, "DAMAGED"] } };
  if (scope === "putAway") {
    const stores = (await getSettings()).destinations.filter((d) => d.store).map((d) => d.key);
    filter = { OR: [{ status: { in: [...active, "DAMAGED"] } }, { status: "SENT", destination: { in: stores } }] };
  }
  if (scope === "cut") filter = { status: { in: ["RECEIVED", "OUT_OF_RACK", "AT_VADGAON", "RETURNED"] }, leftCm: { gt: 0 }, depth: { lt: MAX_DEPTH } };
  if (scope === "send") filter = { status: { in: active }, leftCm: { gt: 0 } };
  if (scope === "return") filter = { status: "SENT" };
  const ownerRoots = q !== "*" && owner ? await prisma.item.findMany({
    where: { millRef: { OR: [
      { materialNo: { contains: q, mode: "insensitive" } },
      { rollNo: { contains: q, mode: "insensitive" } },
      { millBarcode: { equals: q, mode: "insensitive" } },
    ] } },
    select: { code: true }, take: 61,
  }) : [];
  const query: Prisma.ItemWhereInput = q === "*" ? {} : {
    OR: [
      { code: { contains: q, mode: "insensitive" } },
      { rollNo: { contains: q, mode: "insensitive" } },
      { rack: { code: { contains: q, mode: "insensitive" } } },
      { rack: { name: { contains: q, mode: "insensitive" } } },
      { category: { equals: q, mode: "insensitive" } },
      ...ownerRoots.slice(0, 60).flatMap((r) => [{ code: r.code }, { code: { startsWith: `${r.code}-` } }]),
    ],
  };
  const rows = await prisma.item.findMany({
    where: { AND: [filter, query] },
    select: { code: true, rollNo: true, kind: true, leftCm: true, status: true, category: true, rack: { select: { code: true, name: true } } },
    orderBy: [{ rollNo: "asc" }, { code: "asc" }], take: 61,
  });
  return { rows: rows.slice(0, 60).map((r) => ({ ...r, rack: r.rack ? [r.rack.code, r.rack.name].filter(Boolean).join(" · ") : null })), limited: rows.length > 60 || ownerRoots.length > 60 };
}

