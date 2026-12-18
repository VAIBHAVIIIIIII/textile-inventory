import { prisma, type Tx } from "../db";
import { d, r2, sum, type Dec, Decimal } from "../decimal";
import { shop } from "../config";
import { metersOnRack, recordMovement, StockError } from "./stock";

export type LineInput = {
  articleId: number;
  rackId: number;
  meters: number | string;
  ratePerM: number | string;
  lotNo?: string | null;
  grade?: string | null;
};

type Totals = {
  lines: { articleId: number; rackId: number; lotNo: string | null; grade: string | null; meters: Dec; ratePerM: Dec; gstRate: Dec; amount: Dec }[];
  subtotal: Dec; freight: Dec; cgst: Dec; sgst: Dec; igst: Dec; roundOff: Dec; total: Dec; interState: boolean;
};

/** Indian financial year label, e.g. 2026-27 for any date from 1 Apr 2026 to 31 Mar 2027. */
export function financialYear(date: Date) {
  const ist = new Date(date.getTime() + 330 * 60000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

export async function nextSaleInvoiceNo(date: Date, db: Tx = prisma) {
  const prefix = `INV/${financialYear(date)}/`;
  const last = await db.invoice.findFirst({
    where: { kind: "SALE", invoiceNo: { startsWith: prefix } },
    orderBy: { invoiceNo: "desc" },
    select: { invoiceNo: true },
  });
  const n = last ? parseInt(last.invoiceNo.slice(prefix.length), 10) + 1 : 1;
  return `${prefix}${String(n).padStart(4, "0")}`;
}

/**
 * GST is split CGST + SGST inside the shop's state and charged as IGST across states.
 * Freight and insurance on a bill are part of the taxable value and take the GST rate of
 * the goods (the highest rate on the bill when lines differ), as mills bill them.
 */
export async function computeTotals(
  lines: LineInput[], partyState: string | null | undefined, db: Tx = prisma, freightIn: number | string | Dec = 0,
): Promise<Totals> {
  if (!lines.length) throw new StockError("Add at least one line");
  const articles = await db.article.findMany({ where: { id: { in: lines.map((l) => l.articleId) } } });
  const byId = new Map(articles.map((a) => [a.id, a]));
  const interState = !!partyState && partyState.trim().toLowerCase() !== shop.state.trim().toLowerCase();
  const out: Totals["lines"] = [];
  let cgst = new Decimal(0), sgst = new Decimal(0), igst = new Decimal(0);
  for (const l of lines) {
    const a = byId.get(l.articleId);
    if (!a) throw new StockError("One of the articles no longer exists");
    const meters = r2(l.meters);
    const rate = r2(l.ratePerM);
    if (meters.lte(0)) throw new StockError(`Enter meters for ${a.articleNo}`);
    if (rate.lt(0)) throw new StockError(`Rate for ${a.articleNo} can't be negative`);
    const amount = r2(meters.times(rate));
    const tax = amount.times(a.gstRate).div(100);
    if (interState) igst = igst.plus(tax);
    else { cgst = cgst.plus(tax.div(2)); sgst = sgst.plus(tax.div(2)); }
    out.push({ articleId: a.id, rackId: l.rackId, lotNo: l.lotNo || null, grade: l.grade?.trim() || null, meters, ratePerM: rate, gstRate: d(a.gstRate), amount });
  }
  const freight = r2(freightIn || 0);
  if (freight.lt(0)) throw new StockError("Freight can't be negative");
  if (freight.gt(0)) {
    const rate = out.reduce((m, l) => (l.gstRate.gt(m) ? l.gstRate : m), new Decimal(0));
    const tax = freight.times(rate).div(100);
    if (interState) igst = igst.plus(tax);
    else { cgst = cgst.plus(tax.div(2)); sgst = sgst.plus(tax.div(2)); }
  }
  cgst = r2(cgst); sgst = r2(sgst); igst = r2(igst);
  const subtotal = sum(out, (l) => l.amount).plus(freight);
  const exact = subtotal.plus(cgst).plus(sgst).plus(igst);
  const total = exact.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  return { lines: out, subtotal, freight, cgst, sgst, igst, roundOff: r2(total.minus(exact)), total, interState };
}

export async function createSale(input: {
  partyId: number;
  date?: Date;
  lines: LineInput[];
  notes?: string | null;
  paidAmount?: number | string;
  paymentMode?: string;
  userId?: number | null;
}) {
  const date = input.date ?? new Date();
  return prisma.$transaction(async (tx) => {
    const party = await tx.party.findUniqueOrThrow({ where: { id: input.partyId } });
    const totals = await computeTotals(input.lines, party.state, tx);

    // Walk-in and wholesale sales may not take a rack below zero.
    const need = new Map<string, Dec>();
    for (const l of totals.lines) {
      const k = `${l.articleId}:${l.rackId}`;
      need.set(k, (need.get(k) ?? new Decimal(0)).plus(l.meters));
    }
    for (const [k, meters] of need) {
      const [articleId, rackId] = k.split(":").map(Number);
      const available = await metersOnRack(articleId, rackId, tx);
      if (available.lt(meters)) {
        const a = await tx.article.findUnique({ where: { id: articleId } });
        const r = await tx.rack.findUnique({ where: { id: rackId } });
        throw new StockError(
          `Rack ${r?.rackNo} has only ${available.toFixed(2)} m of ${a?.articleNo}, but the bill needs ${meters.toFixed(2)} m`,
        );
      }
    }

    const invoiceNo = await nextSaleInvoiceNo(date, tx);
    const invoice = await tx.invoice.create({
      data: {
        invoiceNo, kind: "SALE", partyId: party.id, date, placeOfSupply: party.state || shop.state,
        subtotal: totals.subtotal, cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst,
        roundOff: totals.roundOff, total: totals.total, notes: input.notes || null, userId: input.userId ?? null,
        lines: { create: totals.lines },
      },
      include: { lines: true },
    });
    for (const line of invoice.lines) {
      await recordMovement(tx, {
        articleId: line.articleId, rackId: line.rackId, meters: d(line.meters).neg(), type: "SALE",
        refType: "invoice", refId: invoice.id, lotNo: line.lotNo, userId: input.userId, at: date,
      });
    }
    const paid = r2(input.paidAmount ?? 0);
    if (paid.gt(0)) {
      await tx.payment.create({
        data: { partyId: party.id, invoiceId: invoice.id, direction: "IN", amount: paid, date, mode: input.paymentMode || "Cash" },
      });
    }
    return invoice;
  });
}

export type RollInput = {
  rollNo: string;
  articleId: number;
  rackId: number;
  lotNo?: string | null;
  grade?: string | null;
  meters: number | string;
  netWtKg?: number | string | null;
  grossWtKg?: number | string | null;
  pieces?: string | null;
};

export type PurchaseInput = {
  partyId: number;
  supplierInvoiceNo: string;
  date?: Date;
  lines: LineInput[];
  notes?: string | null;
  paidAmount?: number | string;
  paymentMode?: string;
  userId?: number | null;
  poNo?: string | null;
  transporter?: string | null;
  lrNo?: string | null;
  ewayBillNo?: string | null;
  packages?: number | null;
  netWtKg?: number | string | null;
  grossWtKg?: number | string | null;
  freight?: number | string | null;
  rolls?: RollInput[];
};

const optDec = (v: number | string | null | undefined) => (v === null || v === undefined || v === "" ? null : r2(v));

export async function createPurchase(input: PurchaseInput) {
  return prisma.$transaction((tx) => createPurchaseTx(tx, input));
}

/** Enter a supplier's bill: adds the meters to the racks and records each roll, if listed. */
export async function createPurchaseTx(tx: Tx, input: PurchaseInput) {
  const date = input.date ?? new Date();
  const invoiceNo = input.supplierInvoiceNo.trim();
  if (!invoiceNo) throw new StockError("Enter the supplier's bill number");
  const party = await tx.party.findUniqueOrThrow({ where: { id: input.partyId } });
  const clash = await tx.invoice.findFirst({
    where: { kind: "PURCHASE", partyId: party.id, OR: [{ invoiceNo }, { invoiceNo: `${invoiceNo} (${party.id})` }] },
  });
  if (clash) throw new StockError(`Bill ${invoiceNo} from ${party.name} is already entered`);
  const totals = await computeTotals(input.lines, party.state, tx, input.freight ?? 0);

  const rolls = input.rolls ?? [];
  if (rolls.length) {
    const nos = rolls.map((r) => r.rollNo.trim());
    if (nos.some((n) => !n)) throw new StockError("Every roll needs a roll number");
    const dup = nos.find((n, i) => nos.indexOf(n) !== i);
    if (dup) throw new StockError(`Roll ${dup} is listed twice on this bill`);
    // Rolls must add up to the meters of the lines they belong to (same article, rack and lot).
    const group = (x: { articleId: number; rackId: number; lotNo?: string | null }) => `${x.articleId}|${x.rackId}|${x.lotNo?.trim() || ""}`;
    const lineM = new Map<string, Dec>(), rollM = new Map<string, Dec>();
    for (const l of totals.lines) lineM.set(group(l), (lineM.get(group(l)) ?? new Decimal(0)).plus(l.meters));
    for (const r of rolls) rollM.set(group(r), (rollM.get(group(r)) ?? new Decimal(0)).plus(r2(r.meters)));
    for (const [k, m] of rollM) {
      const want = lineM.get(k);
      if (!want) throw new StockError("A roll doesn't match any line on the bill (article, rack and lot)");
      if (!want.minus(m).abs().lte(0.01)) {
        throw new StockError(`The rolls add up to ${m.toString()} m but the line says ${want.toString()} m`);
      }
    }
    const existing = await tx.roll.findMany({ where: { supplierId: party.id, rollNo: { in: nos } }, select: { rollNo: true } });
    if (existing.length) {
      throw new StockError(`Roll ${existing.map((r) => r.rollNo).slice(0, 3).join(", ")} from ${party.name} is already in stock records`);
    }
  }

  // Purchase bill numbers are the supplier's; keep them unique per supplier.
  const storedNo = (await tx.invoice.findFirst({ where: { kind: "PURCHASE", invoiceNo } })) ? `${invoiceNo} (${party.id})` : invoiceNo;
  const invoice = await tx.invoice.create({
    data: {
      invoiceNo: storedNo, kind: "PURCHASE", partyId: party.id, date, placeOfSupply: shop.state,
      poNo: input.poNo || null, transporter: input.transporter || null, lrNo: input.lrNo || null,
      ewayBillNo: input.ewayBillNo || null,
      packages: input.packages ?? (rolls.length || null),
      netWtKg: optDec(input.netWtKg) ?? (rolls.some((r) => r.netWtKg) ? sum(rolls, (r) => r.netWtKg) : null),
      grossWtKg: optDec(input.grossWtKg) ?? (rolls.some((r) => r.grossWtKg) ? sum(rolls, (r) => r.grossWtKg) : null),
      freight: totals.freight,
      subtotal: totals.subtotal, cgst: totals.cgst, sgst: totals.sgst, igst: totals.igst,
      roundOff: totals.roundOff, total: totals.total, notes: input.notes || null, userId: input.userId ?? null,
      lines: { create: totals.lines },
    },
    include: { lines: true },
  });
  for (const line of invoice.lines) {
    await recordMovement(tx, {
      articleId: line.articleId, rackId: line.rackId, meters: line.meters, type: "PURCHASE",
      refType: "invoice", refId: invoice.id, lotNo: line.lotNo, userId: input.userId, at: date,
    });
  }
  // Remember what this supplier charged, per article and grade, as the default for the next bill.
  for (const line of invoice.lines) {
    const grade = line.grade ?? "";
    await tx.supplierRate.upsert({
      where: { partyId_articleId_grade: { partyId: party.id, articleId: line.articleId, grade } },
      create: { partyId: party.id, articleId: line.articleId, grade, ratePerM: line.ratePerM },
      update: { ratePerM: line.ratePerM },
    });
  }
  if (rolls.length) {
    await tx.roll.createMany({
      data: rolls.map((r) => ({
        rollNo: r.rollNo.trim(), articleId: r.articleId, rackId: r.rackId, supplierId: party.id, invoiceId: invoice.id,
        lotNo: r.lotNo || null, grade: r.grade || null, meters: r2(r.meters), netWtKg: optDec(r.netWtKg),
        grossWtKg: optDec(r.grossWtKg), pieces: r.pieces || null, receivedAt: date,
      })),
    });
  }
  const paid = r2(input.paidAmount ?? 0);
  if (paid.gt(0)) {
    await tx.payment.create({
      data: { partyId: party.id, invoiceId: invoice.id, direction: "OUT", amount: paid, date, mode: input.paymentMode || "Cash" },
    });
  }
  return invoice;
}

export async function recordPayment(input: {
  partyId: number;
  direction: "IN" | "OUT";
  amount: number | string;
  date?: Date;
  mode?: string;
  reference?: string | null;
  invoiceId?: number | null;
}) {
  const amount = r2(input.amount);
  if (amount.lte(0)) throw new StockError("Enter an amount");
  return prisma.payment.create({
    data: {
      partyId: input.partyId, direction: input.direction, amount, date: input.date ?? new Date(),
      mode: input.mode || "Cash", reference: input.reference || null, invoiceId: input.invoiceId ?? null,
    },
  });
}

/** Positive: the party owes the shop. Negative: the shop owes the party. */
export async function partyBalances(partyIds?: number[], db: Tx = prisma): Promise<Map<number, Dec>> {
  const where = partyIds ? { partyId: { in: partyIds } } : {};
  const [parties, inv, pay] = await Promise.all([
    db.party.findMany({ where: partyIds ? { id: { in: partyIds } } : {}, select: { id: true, openingBalance: true } }),
    db.invoice.groupBy({ by: ["partyId", "kind"], where, _sum: { total: true } }),
    db.payment.groupBy({ by: ["partyId", "direction"], where, _sum: { amount: true } }),
  ]);
  const bal = new Map(parties.map((p) => [p.id, d(p.openingBalance)]));
  for (const r of inv) {
    const t = d(r._sum.total);
    bal.set(r.partyId, (bal.get(r.partyId) ?? new Decimal(0)).plus(r.kind === "SALE" ? t : t.neg()));
  }
  for (const r of pay) {
    const a = d(r._sum.amount);
    bal.set(r.partyId, (bal.get(r.partyId) ?? new Decimal(0)).plus(r.direction === "IN" ? a.neg() : a));
  }
  return bal;
}

export async function invoicePaid(invoiceId: number, db: Tx = prisma) {
  const agg = await db.payment.aggregate({ where: { invoiceId }, _sum: { amount: true } });
  return d(agg._sum.amount);
}
