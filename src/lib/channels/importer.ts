import type { ChannelOrderStatus, ReturnKind } from "@prisma/client";
import { prisma, type Tx } from "../db";
import { d, r2, sum, Decimal } from "../decimal";
import { allocateFromRacks, recordMovement, StockError } from "../services/stock";
import { isCourierReturn, normalizeStatus, parseDate, parseQty } from "./parse";

export type NormalizedLine = { lineKey: string; sku: string; title?: string; qty: number; price: number | string };
export type NormalizedOrder = {
  platformOrderId: string;
  orderedAt: Date;
  status: ChannelOrderStatus;
  rawStatus?: string;
  buyerCity?: string;
  buyerState?: string;
  lines: NormalizedLine[];
  raw?: unknown;
};

export type ImportResult = {
  rowsTotal: number;
  created: number;
  updated: number;
  skipped: number;
  unmappedSkus: string[];
  errors: string[];
  batchId?: number;
};

/** Group report rows (one row per order item) into orders using a column mapping. */
export function rowsToOrders(rows: Record<string, string>[], mapping: Record<string, string>) {
  const get = (r: Record<string, string>, k: string) => (mapping[k] ? (r[mapping[k]] ?? "").trim() : "");
  const orders = new Map<string, NormalizedOrder>();
  const errors: string[] = [];
  rows.forEach((r, i) => {
    const orderId = get(r, "orderId");
    const sku = get(r, "sku");
    if (!orderId || !sku) {
      errors.push(`Row ${i + 2}: no order ID or SKU, skipped`);
      return;
    }
    const orderedAt = parseDate(get(r, "orderDate"));
    if (!orderedAt) {
      errors.push(`Row ${i + 2}: couldn't read the order date "${get(r, "orderDate")}", skipped`);
      return;
    }
    const rawStatus = get(r, "status");
    let o = orders.get(orderId);
    if (!o) {
      o = {
        platformOrderId: orderId, orderedAt, status: normalizeStatus(rawStatus), rawStatus,
        buyerCity: get(r, "city") || undefined, buyerState: get(r, "state") || undefined, lines: [], raw: [],
      };
      orders.set(orderId, o);
    }
    let lineKey = get(r, "orderItemId") || sku;
    if (o.lines.some((l) => l.lineKey === lineKey)) lineKey = `${lineKey}#${o.lines.length + 1}`;
    o.lines.push({ lineKey, sku, title: get(r, "title") || undefined, qty: parseQty(get(r, "qty")), price: get(r, "price") || 0 });
    (o.raw as unknown[]).push(r);
  });
  return { orders: [...orders.values()], errors };
}

/** Create or update orders and keep stock in step with each line's status. Used by imports and API sync. */
export async function upsertOrders(
  channelId: number,
  orders: NormalizedOrder[],
  opts: { source: "import" | "api" | "demo"; batchId?: number; userId?: number | null },
) {
  const channel = await prisma.channel.findUniqueOrThrow({ where: { id: channelId } });
  const skus = await prisma.channelSku.findMany({ where: { channelId } });
  const skuByCode = new Map(skus.map((s) => [s.platformSku.toLowerCase(), s]));
  const result = { created: 0, updated: 0, unmapped: new Set<string>(), errors: [] as string[] };

  for (const o of orders) {
    try {
      await prisma.$transaction(async (tx) => {
        const total = sum(o.lines, (l) => l.price);
        const existing = await tx.channelOrder.findUnique({
          where: { channelId_platformOrderId: { channelId, platformOrderId: o.platformOrderId } },
        });
        // Once a return has come in, an older orders report must not move the order back to shipped or delivered.
        const status: ChannelOrderStatus = existing?.status === "RETURNED" ? "RETURNED" : o.status;
        const data = {
          orderedAt: o.orderedAt, status, buyerCity: o.buyerCity ?? null, buyerState: o.buyerState ?? null,
          total: r2(total), raw: (o.raw ?? null) as object, importBatchId: opts.batchId ?? null,
        };
        const order = existing
          ? await tx.channelOrder.update({ where: { id: existing.id }, data })
          : await tx.channelOrder.create({ data: { ...data, channelId, platformOrderId: o.platformOrderId, source: opts.source } });
        if (existing) result.updated++; else result.created++;

        for (const l of o.lines) {
          const sku = skuByCode.get(l.sku.toLowerCase());
          if (!sku) result.unmapped.add(l.sku);
          const line = await tx.channelOrderLine.upsert({
            where: { orderId_lineKey: { orderId: order.id, lineKey: l.lineKey } },
            create: {
              orderId: order.id, lineKey: l.lineKey, platformSku: l.sku, productTitle: l.title ?? null,
              channelSkuId: sku?.id ?? null, qty: l.qty, price: r2(l.price),
              meters: sku ? r2(d(sku.metersPerUnit).times(l.qty)) : null,
            },
            update: {
              qty: l.qty, price: r2(l.price), productTitle: l.title ?? undefined,
              ...(sku ? { channelSkuId: sku.id } : {}),
            },
          });
          await syncLineStock(tx, line.id, order.status, channel.defaultRackId, opts.userId ?? null);
          if (order.status === "RETURNED" && (await tx.return.count({ where: { orderLineId: line.id } })) === 0) {
            await ensureReturn(tx, {
              channelId, orderLineId: line.id, platformReturnId: `${o.platformOrderId}:${l.lineKey}`,
              kind: isCourierReturn(o.rawStatus) ? "COURIER_RTO" : "CUSTOMER", qty: l.qty, reason: o.rawStatus || null,
            });
          }
        }
      });
    } catch (e) {
      result.errors.push(`Order ${o.platformOrderId}: ${(e as Error).message}`);
    }
  }
  return result;
}

/** Take a line's meters off the racks when it is live, and put them back if it gets cancelled. */
export async function syncLineStock(
  tx: Tx, lineId: number, status: ChannelOrderStatus, fallbackRackId: number | null, userId: number | null,
) {
  const line = await tx.channelOrderLine.findUniqueOrThrow({ where: { id: lineId }, include: { channelSku: true, order: true } });
  const active = status !== "CANCELLED";
  if (active && !line.stockDeducted && line.channelSku) {
    const meters = r2(d(line.channelSku.metersPerUnit).times(line.qty));
    const alloc = await allocateFromRacks(tx, line.channelSku.articleId, meters, line.channelSku.rackId, fallbackRackId);
    for (const a of alloc) {
      await recordMovement(tx, {
        articleId: line.channelSku.articleId, rackId: a.rackId, meters: a.meters.neg(), type: "CHANNEL_SALE",
        refType: "channel_order_line", refId: line.id, userId, at: line.order.orderedAt,
        note: `Order ${line.order.platformOrderId}`,
      });
    }
    await tx.channelOrderLine.update({ where: { id: line.id }, data: { stockDeducted: true, meters } });
  } else if (!active && line.stockDeducted) {
    const moves = await tx.stockMovement.groupBy({
      by: ["articleId", "rackId"],
      where: { refType: "channel_order_line", refId: line.id, type: { in: ["CHANNEL_SALE", "CHANNEL_CANCEL"] } },
      _sum: { meters: true },
    });
    for (const m of moves) {
      const net = d(m._sum.meters);
      if (net.lt(0)) {
        await recordMovement(tx, {
          articleId: m.articleId, rackId: m.rackId, meters: net.neg(), type: "CHANNEL_CANCEL",
          refType: "channel_order_line", refId: line.id, userId, note: `Cancelled ${line.order.platformOrderId}`,
        });
      }
    }
    await tx.channelOrderLine.update({ where: { id: line.id }, data: { stockDeducted: false } });
  }
}

async function ensureReturn(
  tx: Tx,
  r: { channelId: number; orderLineId: number; platformReturnId: string; kind: ReturnKind; qty: number; reason: string | null;
    receivedOn?: Date | null; refundAmount?: string | null },
) {
  const existing = await tx.return.findUnique({
    where: { channelId_platformReturnId: { channelId: r.channelId, platformReturnId: r.platformReturnId } },
  });
  if (existing) {
    return tx.return.update({
      where: { id: existing.id },
      data: { reason: r.reason ?? existing.reason, kind: r.kind, ...(r.refundAmount ? { refundAmount: r2(r.refundAmount) } : {}) },
    });
  }
  // A return first seen as an order status gets a stand-in ID; swap it for the real one when the returns report arrives.
  const placeholder = await tx.return.findFirst({
    where: { orderLineId: r.orderLineId, platformReturnId: { contains: ":" }, status: "TO_INSPECT" },
  });
  if (placeholder && r.platformReturnId.indexOf(":") === -1) {
    return tx.return.update({
      where: { id: placeholder.id },
      data: { platformReturnId: r.platformReturnId, reason: r.reason, kind: r.kind, qty: r.qty,
        receivedOn: r.receivedOn ?? null, refundAmount: r.refundAmount ? r2(r.refundAmount) : null },
    });
  }
  if (placeholder) return placeholder;
  return tx.return.create({
    data: {
      channelId: r.channelId, orderLineId: r.orderLineId, platformReturnId: r.platformReturnId, kind: r.kind,
      qty: r.qty, reason: r.reason, receivedOn: r.receivedOn ?? null, refundAmount: r.refundAmount ? r2(r.refundAmount) : null,
    },
  });
}

export async function importOrdersFromRows(input: {
  channelId: number; fileName: string; rows: Record<string, string>[]; mapping: Record<string, string>; userId?: number | null;
}): Promise<ImportResult> {
  const { orders, errors } = rowsToOrders(input.rows, input.mapping);
  const batch = await prisma.importBatch.create({
    data: { channelId: input.channelId, kind: "ORDERS", fileName: input.fileName, rowsTotal: input.rows.length, userId: input.userId ?? null },
  });
  const res = await upsertOrders(input.channelId, orders, { source: "import", batchId: batch.id, userId: input.userId });
  const allErrors = [...errors, ...res.errors];
  const unmapped = [...res.unmapped];
  await prisma.importBatch.update({
    where: { id: batch.id },
    data: { rowsCreated: res.created, rowsUpdated: res.updated, rowsSkipped: errors.length, unmappedSkus: unmapped, errors: allErrors.slice(0, 200) },
  });
  await prisma.channel.update({ where: { id: input.channelId }, data: { lastSyncedAt: new Date() } });
  return { rowsTotal: input.rows.length, created: res.created, updated: res.updated, skipped: errors.length, unmappedSkus: unmapped, errors: allErrors, batchId: batch.id };
}

export async function importReturnsFromRows(input: {
  channelId: number; fileName: string; rows: Record<string, string>[]; mapping: Record<string, string>; userId?: number | null;
}): Promise<ImportResult> {
  const get = (r: Record<string, string>, k: string) => (input.mapping[k] ? (r[input.mapping[k]] ?? "").trim() : "");
  const batch = await prisma.importBatch.create({
    data: { channelId: input.channelId, kind: "RETURNS", fileName: input.fileName, rowsTotal: input.rows.length, userId: input.userId ?? null },
  });
  let created = 0, updated = 0, skipped = 0;
  const errors: string[] = [];
  for (const [i, r] of input.rows.entries()) {
    const orderId = get(r, "orderId");
    if (!orderId) { skipped++; errors.push(`Row ${i + 2}: no order ID, skipped`); continue; }
    const order = await prisma.channelOrder.findUnique({
      where: { channelId_platformOrderId: { channelId: input.channelId, platformOrderId: orderId } },
      include: { lines: true },
    });
    if (!order) { skipped++; errors.push(`Row ${i + 2}: order ${orderId} isn't in the system yet. Import the orders report first.`); continue; }
    const itemId = get(r, "orderItemId");
    const sku = get(r, "sku").toLowerCase();
    const line =
      order.lines.find((l) => itemId && l.lineKey === itemId) ??
      order.lines.find((l) => sku && l.platformSku.toLowerCase() === sku) ??
      (order.lines.length === 1 ? order.lines[0] : undefined);
    if (!line) { skipped++; errors.push(`Row ${i + 2}: couldn't tell which item of order ${orderId} came back`); continue; }
    const returnId = get(r, "returnId") || `${orderId}:${line.lineKey}`;
    const before = await prisma.return.count({ where: { channelId: input.channelId, platformReturnId: returnId } });
    try {
      await prisma.$transaction(async (tx) => {
        await ensureReturn(tx, {
          channelId: input.channelId, orderLineId: line.id, platformReturnId: returnId,
          kind: isCourierReturn(get(r, "returnType") || get(r, "reason")) ? "COURIER_RTO" : "CUSTOMER",
          qty: Math.min(parseQty(get(r, "qty")), line.qty), reason: get(r, "reason") || null,
          receivedOn: parseDate(get(r, "returnDate")), refundAmount: get(r, "refund") || null,
        });
        await tx.channelOrder.update({ where: { id: order.id }, data: { status: "RETURNED" } });
      });
      if (before) updated++; else created++;
    } catch (e) {
      skipped++;
      errors.push(`Row ${i + 2}: ${(e as Error).message}`);
    }
  }
  await prisma.importBatch.update({
    where: { id: batch.id },
    data: { rowsCreated: created, rowsUpdated: updated, rowsSkipped: skipped, errors: errors.slice(0, 200) },
  });
  return { rowsTotal: input.rows.length, created, updated, skipped, unmappedSkus: [], errors, batchId: batch.id };
}

/** After a SKU is mapped, link earlier order lines that used it and take their stock off the racks. */
export async function applyPendingForSku(channelSkuId: number, userId?: number | null) {
  const sku = await prisma.channelSku.findUniqueOrThrow({ where: { id: channelSkuId }, include: { channel: true } });
  const lines = await prisma.channelOrderLine.findMany({
    where: { platformSku: { equals: sku.platformSku, mode: "insensitive" }, order: { channelId: sku.channelId }, stockDeducted: false },
    include: { order: true },
  });
  let applied = 0;
  for (const l of lines) {
    await prisma.$transaction(async (tx) => {
      await tx.channelOrderLine.update({
        where: { id: l.id },
        data: { channelSkuId: sku.id, meters: r2(d(sku.metersPerUnit).times(l.qty)) },
      });
      await syncLineStock(tx, l.id, l.order.status, sku.channel.defaultRackId, userId ?? null);
    });
    if (l.order.status !== "CANCELLED") applied++;
  }
  return applied;
}

export async function inspectReturn(input: {
  returnId: number; condition: "GOOD" | "DAMAGED"; rackId?: number | null; note?: string | null; userId?: number | null;
}) {
  return prisma.$transaction(async (tx) => {
    const ret = await tx.return.findUniqueOrThrow({
      where: { id: input.returnId },
      include: { orderLine: { include: { channelSku: true, order: true } } },
    });
    if (ret.status !== "TO_INSPECT") throw new StockError("This return has already been checked");
    if (input.condition === "GOOD") {
      const sku = ret.orderLine.channelSku;
      if (!sku) throw new StockError(`Map SKU ${ret.orderLine.platformSku} to an article before restocking`);
      if (!input.rackId) throw new StockError("Pick the rack the cloth goes back to");
      await recordMovement(tx, {
        articleId: sku.articleId, rackId: input.rackId, meters: r2(d(sku.metersPerUnit).times(ret.qty)), type: "RETURN",
        refType: "return", refId: ret.id, userId: input.userId, note: `Return for ${ret.orderLine.order.platformOrderId}`,
      });
    }
    return tx.return.update({
      where: { id: ret.id },
      data: {
        status: input.condition === "GOOD" ? "RESTOCKED" : "DAMAGED",
        restockedRackId: input.condition === "GOOD" ? input.rackId : null,
        inspectedAt: new Date(), inspectionNote: input.note || null, receivedOn: ret.receivedOn ?? new Date(),
      },
    });
  });
}

export const ZERO = new Decimal(0);
