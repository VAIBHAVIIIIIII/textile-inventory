import type { MovementType, Prisma } from "@prisma/client";
import { prisma, type Tx } from "../db";
import { d, r2, type Dec } from "../decimal";

export class StockError extends Error {}

export type RackStock = { articleId: number; rackId: number; meters: Dec };

/** Meters on hand grouped by article and rack (only non-zero rows). */
export async function stockByArticleRack(
  where: Prisma.StockMovementWhereInput = {},
  db: Tx = prisma,
): Promise<RackStock[]> {
  const rows = await db.stockMovement.groupBy({
    by: ["articleId", "rackId"],
    where,
    _sum: { meters: true },
  });
  return rows
    .map((r) => ({ articleId: r.articleId, rackId: r.rackId, meters: d(r._sum.meters) }))
    .filter((r) => !r.meters.isZero());
}

/** Meters on hand per article (all racks). */
export async function stockByArticle(db: Tx = prisma): Promise<Map<number, Dec>> {
  const rows = await db.stockMovement.groupBy({ by: ["articleId"], _sum: { meters: true } });
  return new Map(rows.map((r) => [r.articleId, d(r._sum.meters)]));
}

export async function metersOnRack(articleId: number, rackId: number, db: Tx = prisma): Promise<Dec> {
  const agg = await db.stockMovement.aggregate({ where: { articleId, rackId }, _sum: { meters: true } });
  return d(agg._sum.meters);
}

export async function recordMovement(
  db: Tx,
  m: {
    articleId: number;
    rackId: number;
    meters: Dec | number | string;
    type: MovementType;
    refType?: string;
    refId?: number;
    lotNo?: string | null;
    note?: string | null;
    userId?: number | null;
    at?: Date;
  },
) {
  const meters = r2(m.meters);
  if (meters.isZero()) return null;
  return db.stockMovement.create({
    data: {
      articleId: m.articleId,
      rackId: m.rackId,
      meters,
      type: m.type,
      refType: m.refType,
      refId: m.refId,
      lotNo: m.lotNo || null,
      note: m.note || null,
      userId: m.userId ?? null,
      at: m.at,
    },
  });
}

/**
 * Decide which racks to take `meters` of an article from. The preferred rack goes first,
 * then racks with the most stock. If there is not enough stock anywhere, the shortfall is
 * taken from the first rack (stock goes negative and shows up as a warning), so a marketplace
 * order is never lost.
 */
export async function allocateFromRacks(
  db: Tx,
  articleId: number,
  meters: Dec,
  preferredRackId?: number | null,
  fallbackRackId?: number | null,
): Promise<{ rackId: number; meters: Dec }[]> {
  const stock = (await stockByArticleRack({ articleId }, db)).filter((s) => s.meters.gt(0));
  stock.sort((a, b) => {
    if (a.rackId === preferredRackId) return -1;
    if (b.rackId === preferredRackId) return 1;
    return b.meters.comparedTo(a.meters);
  });
  const out: { rackId: number; meters: Dec }[] = [];
  let left = r2(meters);
  for (const s of stock) {
    if (left.lte(0)) break;
    const take = s.meters.gte(left) ? left : s.meters;
    out.push({ rackId: s.rackId, meters: take });
    left = left.minus(take);
  }
  if (left.gt(0)) {
    const rackId = out[0]?.rackId ?? preferredRackId ?? fallbackRackId ?? stock[0]?.rackId;
    let target = rackId;
    if (!target) {
      const anyRack = await db.rack.findFirst({ orderBy: { rackNo: "asc" } });
      if (!anyRack) throw new StockError("Add at least one rack first");
      target = anyRack.id;
    }
    const existing = out.find((o) => o.rackId === target);
    if (existing) existing.meters = existing.meters.plus(left);
    else out.push({ rackId: target, meters: left });
  }
  return out;
}

export async function transferStock(input: {
  articleId: number;
  fromRackId: number;
  toRackId: number;
  meters: number | string;
  lotNo?: string | null;
  note?: string | null;
  userId?: number | null;
}) {
  const meters = r2(input.meters);
  if (meters.lte(0)) throw new StockError("Enter the meters to move");
  if (input.fromRackId === input.toRackId) throw new StockError("Pick two different racks");
  return prisma.$transaction(async (tx) => {
    const available = await metersOnRack(input.articleId, input.fromRackId, tx);
    if (available.lt(meters)) {
      throw new StockError(`Only ${available.toFixed(2)} m of this article is on that rack`);
    }
    const out = await recordMovement(tx, {
      articleId: input.articleId, rackId: input.fromRackId, meters: meters.neg(), type: "TRANSFER_OUT",
      refType: "transfer", lotNo: input.lotNo, note: input.note, userId: input.userId,
    });
    const into = await recordMovement(tx, {
      articleId: input.articleId, rackId: input.toRackId, meters, type: "TRANSFER_IN",
      refType: "transfer", refId: out?.id, lotNo: input.lotNo, note: input.note, userId: input.userId,
    });
    if (out && into) await tx.stockMovement.update({ where: { id: out.id }, data: { refId: into.id } });
    return { out, into };
  });
}

/** Owner correction after a physical count, or writing off damaged cloth. */
export async function adjustStock(input: {
  articleId: number;
  rackId: number;
  meters: number | string; // signed
  type: "ADJUSTMENT" | "DAMAGE" | "OPENING";
  note?: string | null;
  lotNo?: string | null;
  userId?: number | null;
  at?: Date;
}) {
  let meters = r2(input.meters);
  if (meters.isZero()) throw new StockError("Enter a non-zero amount");
  if (input.type === "DAMAGE") meters = meters.abs().neg();
  return prisma.$transaction(async (tx) => {
    if (meters.lt(0)) {
      const available = await metersOnRack(input.articleId, input.rackId, tx);
      if (available.plus(meters).lt(0)) {
        throw new StockError(`Only ${available.toFixed(2)} m is on that rack`);
      }
    }
    return recordMovement(tx, { ...input, meters });
  });
}
