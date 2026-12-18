import { prisma } from "../db";
import { Decimal, d, r2, type Dec } from "../decimal";
import { partyBalances } from "./invoices";

/**
 * Money: profit and loss, and the cash book.
 *
 * Profit and loss is worked out without GST, since GST collected is owed to the government
 * and GST paid on purchases is claimed back. Cloth sold is costed at each article's average
 * purchase cost per meter (all purchase bills, freight included), falling back to the
 * article's purchase rate when it has never been bought on a bill.
 */

export const MODES = ["Cash", "UPI", "Bank", "Cheque"] as const;

export const OUT_CATEGORIES = [
  "Rent",
  "Salaries",
  "Electricity",
  "Transport and freight",
  "Marketplace fees",
  "Packing material",
  "Shop upkeep",
  "Other expense",
  "Owner drawings",
] as const;
export const IN_CATEGORIES = ["Marketplace payout", "Other income", "Owner capital"] as const;

/** Categories that move money but are not income or expense. */
const NOT_PROFIT = new Set(["Owner drawings", "Owner capital", "Marketplace payout"]);

export function isCategory(direction: "IN" | "OUT", c: string) {
  return (direction === "IN" ? (IN_CATEGORIES as readonly string[]) : (OUT_CATEGORIES as readonly string[])).includes(c);
}

/** Average purchase cost per meter, ex GST, per article. */
export async function averageCosts(until?: Date): Promise<Map<number, Dec>> {
  const [lines, bills, articles] = await Promise.all([
    prisma.invoiceLine.findMany({
      where: { invoice: { kind: "PURCHASE", ...(until ? { date: { lt: until } } : {}) } },
      select: { articleId: true, meters: true, amount: true, invoiceId: true },
    }),
    prisma.invoice.findMany({
      where: { kind: "PURCHASE", freight: { gt: 0 }, ...(until ? { date: { lt: until } } : {}) },
      select: { id: true, freight: true, subtotal: true },
    }),
    prisma.article.findMany({ select: { id: true, purchaseRatePerM: true, ratePerM: true } }),
  ]);
  // Spread each bill's freight over its lines by value, so freight is part of what the cloth cost.
  // A bill's subtotal already includes its freight.
  const freightShare = new Map(bills.map((b) => {
    const goods = d(b.subtotal).minus(b.freight);
    return [b.id, goods.gt(0) ? d(b.freight).div(goods) : d(0)];
  }));
  const totals = new Map<number, { m: Dec; v: Dec }>();
  for (const l of lines) {
    const t = totals.get(l.articleId) ?? { m: d(0), v: d(0) };
    const v = d(l.amount).mul(d(1).plus(freightShare.get(l.invoiceId) ?? 0));
    totals.set(l.articleId, { m: t.m.plus(l.meters), v: t.v.plus(v) });
  }
  const out = new Map<number, Dec>();
  for (const a of articles) {
    const t = totals.get(a.id);
    out.set(a.id, t && t.m.gt(0) ? t.v.div(t.m) : d(a.purchaseRatePerM ?? 0));
  }
  return out;
}

export type ProfitAndLoss = {
  counterSales: Dec;
  onlineSales: Dec;
  otherIncome: Dec;
  revenue: Dec;
  metersSold: Dec;
  costOfCloth: Dec;
  grossProfit: Dec;
  expenses: { category: string; amount: Dec }[];
  writeOffs: Dec;
  totalExpenses: Dec;
  netProfit: Dec;
  /** net profit as a % of revenue, or null when there was no revenue */
  margin: number | null;
};

export async function profitAndLoss(start: Date, end: Date): Promise<ProfitAndLoss> {
  const range = { gte: start, lt: end };
  const [sales, online, entries, moves, costs] = await Promise.all([
    prisma.invoice.findMany({ where: { kind: "SALE", date: range }, select: { subtotal: true } }),
    prisma.channelOrderLine.findMany({
      where: { order: { orderedAt: range, status: { notIn: ["CANCELLED", "RETURNED"] } } },
      select: { price: true, channelSku: { select: { article: { select: { gstRate: true } } } } },
    }),
    prisma.cashEntry.findMany({ where: { date: range }, select: { direction: true, category: true, amount: true } }),
    prisma.stockMovement.groupBy({
      by: ["articleId", "type"],
      where: { at: range, type: { in: ["SALE", "CHANNEL_SALE", "CHANNEL_CANCEL", "RETURN", "DAMAGE"] } },
      _sum: { meters: true },
    }),
    averageCosts(end),
  ]);

  const counterSales = sales.reduce((s, i) => s.plus(i.subtotal), d(0)); // taxable value, freight charged included
  // Marketplace prices include GST; take it out at the article's rate (5% when the SKU isn't mapped yet).
  const onlineSales = online.reduce((s, l) => {
    const gst = d(l.channelSku?.article.gstRate ?? 5);
    return s.plus(d(l.price).div(d(1).plus(gst.div(100))));
  }, d(0));

  let otherIncome = d(0);
  const byCat = new Map<string, Dec>();
  for (const e of entries) {
    if (NOT_PROFIT.has(e.category)) continue;
    if (e.direction === "IN") otherIncome = otherIncome.plus(e.amount);
    else byCat.set(e.category, (byCat.get(e.category) ?? d(0)).plus(e.amount));
  }

  let metersSold = d(0);
  let costOfCloth = d(0);
  let writeOffs = d(0);
  for (const m of moves) {
    const meters = d(m._sum.meters).neg(); // movements out are negative
    const cost = meters.mul(costs.get(m.articleId) ?? 0);
    if (m.type === "DAMAGE") writeOffs = writeOffs.plus(cost);
    else {
      metersSold = metersSold.plus(meters);
      costOfCloth = costOfCloth.plus(cost);
    }
  }

  const revenue = counterSales.plus(onlineSales).plus(otherIncome);
  const grossProfit = counterSales.plus(onlineSales).minus(costOfCloth);
  const expenses = [...byCat.entries()].map(([category, amount]) => ({ category, amount: r2(amount) })).sort((a, b) => b.amount.cmp(a.amount));
  const totalExpenses = expenses.reduce((s, e) => s.plus(e.amount), d(0)).plus(writeOffs);
  const netProfit = grossProfit.plus(otherIncome).minus(totalExpenses);
  return {
    counterSales: r2(counterSales), onlineSales: r2(onlineSales), otherIncome: r2(otherIncome), revenue: r2(revenue),
    metersSold: r2(metersSold), costOfCloth: r2(costOfCloth), grossProfit: r2(grossProfit), expenses,
    writeOffs: r2(writeOffs), totalExpenses: r2(totalExpenses), netProfit: r2(netProfit),
    margin: revenue.gt(0) ? Math.round(netProfit.div(revenue).mul(1000).toNumber()) / 10 : null,
  };
}

export type CashLine = {
  key: string;
  date: Date;
  direction: "IN" | "OUT";
  what: string; // category, or "Payment from/to"
  who: string | null;
  mode: string;
  amount: Dec;
  reference: string | null;
  href: string | null;
  entryId: number | null;
};

async function cashLines(where: { gte?: Date; lt?: Date }): Promise<CashLine[]> {
  const [pays, entries] = await Promise.all([
    prisma.payment.findMany({ where: { date: where }, include: { party: { select: { id: true, name: true } }, invoice: { select: { invoiceNo: true } } } }),
    prisma.cashEntry.findMany({ where: { date: where } }),
  ]);
  const lines: CashLine[] = [
    ...pays.map((p) => ({
      key: `p${p.id}`, date: p.date, direction: p.direction, mode: p.mode, amount: d(p.amount), entryId: null,
      what: p.direction === "IN" ? "Payment received" : "Payment to supplier",
      who: p.party.name, reference: p.reference ?? (p.invoice ? `Bill ${p.invoice.invoiceNo}` : null), href: `/parties/${p.party.id}`,
    })),
    ...entries.map((e) => ({
      key: `e${e.id}`, date: e.date, direction: e.direction, mode: e.mode, amount: d(e.amount), entryId: e.id,
      what: e.category, who: e.paidTo, reference: e.reference, href: null,
    })),
  ];
  return lines.sort((a, b) => b.date.getTime() - a.date.getTime());
}

export async function cashBook(start: Date, end: Date) {
  const [lines, before] = await Promise.all([cashLines({ gte: start, lt: end }), cashLines({ lt: start })]);
  const modes = new Map<string, { opening: Dec; in: Dec; out: Dec }>(MODES.map((m) => [m, { opening: d(0), in: d(0), out: d(0) }]));
  const row = (m: string) => modes.get(m) ?? modes.set(m, { opening: d(0), in: d(0), out: d(0) }).get(m)!;
  for (const l of before) {
    const r = row(l.mode);
    r.opening = l.direction === "IN" ? r.opening.plus(l.amount) : r.opening.minus(l.amount);
  }
  for (const l of lines) {
    const r = row(l.mode);
    if (l.direction === "IN") r.in = r.in.plus(l.amount);
    else r.out = r.out.plus(l.amount);
  }
  const byMode = [...modes.entries()].map(([mode, r]) => ({ mode, ...r, closing: r.opening.plus(r.in).minus(r.out) }));
  const moneyIn = byMode.reduce((s, r) => s.plus(r.in), d(0));
  const moneyOut = byMode.reduce((s, r) => s.plus(r.out), d(0));
  return { lines, byMode, moneyIn, moneyOut, net: moneyIn.minus(moneyOut) };
}

/** Money in and out for each of the last n calendar months (IST), oldest first. */
export async function monthlyFlow(n = 6) {
  const now = new Date(Date.now() + 330 * 60000);
  const months = Array.from({ length: n }, (_, i) => {
    const y = now.getUTCFullYear(), m = now.getUTCMonth() - (n - 1 - i);
    return { start: new Date(Date.UTC(y, m, 1) - 330 * 60000), end: new Date(Date.UTC(y, m + 1, 1) - 330 * 60000) };
  });
  const lines = await cashLines({ gte: months[0].start, lt: months[n - 1].end });
  return months.map(({ start, end }) => {
    const inMonth = lines.filter((l) => l.date >= start && l.date < end);
    const label = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "Asia/Kolkata" }).format(start);
    return {
      label,
      in: inMonth.filter((l) => l.direction === "IN").reduce((s, l) => s.plus(l.amount), d(0)),
      out: inMonth.filter((l) => l.direction === "OUT").reduce((s, l) => s.plus(l.amount), d(0)),
    };
  });
}

/** What customers owe the shop and what the shop owes suppliers, from every party's balance. */
export async function dues() {
  const [bal, parties] = await Promise.all([partyBalances(), prisma.party.findMany({ select: { id: true, name: true } })]);
  const names = new Map(parties.map((p) => [p.id, p.name]));
  const toCollect: { id: number; name: string; amount: Dec }[] = [];
  const toPay: { id: number; name: string; amount: Dec }[] = [];
  for (const [id, b] of bal) {
    if (b.gt(0.5)) toCollect.push({ id, name: names.get(id) ?? "", amount: b });
    else if (b.lt(-0.5)) toPay.push({ id, name: names.get(id) ?? "", amount: b.neg() });
  }
  const byAmount = (a: { amount: Dec }, b: { amount: Dec }) => b.amount.cmp(a.amount);
  return {
    toCollect: toCollect.sort(byAmount), toPay: toPay.sort(byAmount),
    totalCollect: toCollect.reduce((s, x) => s.plus(x.amount), new Decimal(0)),
    totalPay: toPay.reduce((s, x) => s.plus(x.amount), new Decimal(0)),
  };
}

export async function addCashEntry(input: {
  direction: "IN" | "OUT"; category: string; amount: string | number; date?: Date; mode?: string;
  paidTo?: string | null; reference?: string | null; notes?: string | null; userId?: number | null;
}) {
  if (!isCategory(input.direction, input.category)) throw new Error("Pick a category from the list");
  const amount = r2(input.amount);
  if (amount.lte(0)) throw new Error("Enter an amount above zero");
  const mode = input.mode && (MODES as readonly string[]).includes(input.mode) ? input.mode : "Cash";
  return prisma.cashEntry.create({
    data: {
      direction: input.direction, category: input.category, amount, date: input.date ?? new Date(), mode,
      paidTo: input.paidTo || null, reference: input.reference || null, notes: input.notes || null, userId: input.userId ?? null,
    },
  });
}
