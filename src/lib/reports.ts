import "server-only";
import { prisma } from "./db";
import { d, r2, Decimal, type Dec } from "./decimal";
import { stockByArticleRack } from "./services/stock";
import { cashBook, profitAndLoss } from "./services/money";

export type Report = { title: string; columns: string[]; rows: (string | number)[][]; totals?: (string | number)[] };
const n2 = (v: Dec | number | null | undefined) => Number(r2(d(v ?? 0)).toFixed(2));
const ist = (dt: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(dt); // yyyy-mm-dd

export const REPORTS = {
  stock: "Stock by article",
  "stock-rack": "Stock by rack",
  rolls: "Rolls in stock",
  sales: "Sales invoices (GST)",
  purchases: "Purchase bills (GST)",
  "sales-article": "Sales by article",
  channels: "Marketplace orders",
  pnl: "Profit and loss",
  cashbook: "Cash book",
} as const;
export type ReportKey = keyof typeof REPORTS;

export async function buildReport(key: ReportKey, start: Date, end: Date): Promise<Report> {
  switch (key) {
    case "stock": {
      const [articles, stock] = await Promise.all([
        prisma.article.findMany({ include: { materialType: true }, orderBy: { articleNo: "asc" } }),
        stockByArticleRack(),
      ]);
      let tm = new Decimal(0), tv = new Decimal(0);
      const rows = articles.map((a) => {
        const mine = stock.filter((s) => s.articleId === a.id);
        const m = mine.reduce((s, x) => s.plus(x.meters), new Decimal(0));
        const value = m.times(d(a.purchaseRatePerM ?? a.ratePerM));
        tm = tm.plus(m); tv = tv.plus(value);
        return [a.articleNo, a.name, a.materialType.name, n2(m), n2(a.minStockM), m.lt(0) ? "Negative" : m.lt(a.minStockM) ? "Low" : "", n2(a.purchaseRatePerM ?? a.ratePerM), n2(value)];
      });
      return { title: REPORTS.stock, columns: ["Article no", "Name", "Material", "Meters", "Min meters", "Flag", "Cost / m", "Stock value"], rows, totals: ["Total", "", "", n2(tm), "", "", "", n2(tv)] };
    }
    case "stock-rack": {
      const [stock, racks, articles] = await Promise.all([stockByArticleRack(), prisma.rack.findMany(), prisma.article.findMany()]);
      const rows = stock
        .map((s) => {
          const r = racks.find((x) => x.id === s.rackId)!, a = articles.find((x) => x.id === s.articleId)!;
          return [r.rackNo, r.location ?? "", a.articleNo, a.name, n2(s.meters), s.meters.lt(0) ? "Negative: check the rack" : ""];
        })
        .sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[2]).localeCompare(String(b[2])));
      return { title: REPORTS["stock-rack"], columns: ["Rack", "Location", "Article no", "Name", "Meters", "Flag"], rows };
    }
    case "rolls": {
      const rolls = await prisma.roll.findMany({
        where: { status: { in: ["IN_STOCK", "CUT"] } }, include: { article: true, rack: true, supplier: true },
        orderBy: [{ rack: { rackNo: "asc" } }, { article: { articleNo: "asc" } }, { rollNo: "asc" }],
      });
      const rows = rolls.map((r) => [
        r.rack.rackNo, r.article.articleNo, r.article.name, r.rollNo, r.lotNo ?? "", r.grade ?? "", n2(r.meters),
        r.netWtKg ? n2(r.netWtKg) : "", r.status === "IN_STOCK" ? "Full" : "Cut", r.supplier?.name ?? "", r.receivedAt.toISOString().slice(0, 10),
      ]);
      const full = rolls.filter((r) => r.status === "IN_STOCK").reduce((a, r) => a + Number(r.meters), 0);
      return {
        title: REPORTS.rolls,
        columns: ["Rack", "Article no", "Name", "Roll no", "Lot", "Grade", "Meters received", "Net kg", "Status", "Supplier", "Received"],
        rows, totals: ["Total", "", "", `${rolls.length} rolls`, "", "", `${n2(full)} in full rolls`, "", "", "", ""],
      };
    }
    case "sales":
    case "purchases": {
      const kind = key === "sales" ? "SALE" : "PURCHASE";
      const inv = await prisma.invoice.findMany({
        where: { kind, date: { gte: start, lt: end } }, include: { party: true, payments: true }, orderBy: [{ date: "asc" }, { id: "asc" }],
      });
      const t = { sub: new Decimal(0), c: new Decimal(0), s: new Decimal(0), i: new Decimal(0), tot: new Decimal(0), paid: new Decimal(0) };
      const rows = inv.map((x) => {
        const paid = x.payments.reduce((s, p) => s.plus(p.amount), new Decimal(0));
        t.sub = t.sub.plus(x.subtotal); t.c = t.c.plus(x.cgst); t.s = t.s.plus(x.sgst); t.i = t.i.plus(x.igst); t.tot = t.tot.plus(x.total); t.paid = t.paid.plus(paid);
        return [ist(x.date), x.invoiceNo, x.party.name, x.party.gstin ?? "", x.placeOfSupply ?? x.party.state ?? "", n2(x.subtotal), n2(x.cgst), n2(x.sgst), n2(x.igst), n2(x.roundOff), n2(x.total), n2(paid)];
      });
      return {
        title: REPORTS[key],
        columns: ["Date", key === "sales" ? "Invoice no" : "Bill no", "Party", "GSTIN", "Place of supply", "Taxable value", "CGST", "SGST", "IGST", "Round off", "Total", "Paid"],
        rows, totals: ["Total", "", `${inv.length} ${key === "sales" ? "invoices" : "bills"}`, "", "", n2(t.sub), n2(t.c), n2(t.s), n2(t.i), "", n2(t.tot), n2(t.paid)],
      };
    }
    case "sales-article": {
      const [lines, orderLines] = await Promise.all([
        prisma.invoiceLine.findMany({ where: { invoice: { kind: "SALE", date: { gte: start, lt: end } } }, include: { article: { include: { materialType: true } } } }),
        prisma.channelOrderLine.findMany({
          where: { order: { orderedAt: { gte: start, lt: end }, status: { notIn: ["CANCELLED"] } }, channelSkuId: { not: null } },
          include: { order: { include: { channel: true } }, channelSku: { include: { article: { include: { materialType: true } } } } },
        }),
      ]);
      const map = new Map<number, { no: string; name: string; mat: string; shopM: Dec; shopV: Dec; onlineM: Dec; onlineV: Dec; returned: number }>();
      const row = (a: { id: number; articleNo: string; name: string; materialType: { name: string } }) => {
        let r = map.get(a.id);
        if (!r) { r = { no: a.articleNo, name: a.name, mat: a.materialType.name, shopM: new Decimal(0), shopV: new Decimal(0), onlineM: new Decimal(0), onlineV: new Decimal(0), returned: 0 }; map.set(a.id, r); }
        return r;
      };
      for (const l of lines) { const r = row(l.article); r.shopM = r.shopM.plus(l.meters); r.shopV = r.shopV.plus(l.amount); }
      for (const l of orderLines) {
        const r = row(l.channelSku!.article);
        if (l.order.status === "RETURNED") { r.returned += l.qty; continue; }
        r.onlineM = r.onlineM.plus(d(l.meters)); r.onlineV = r.onlineV.plus(l.price);
      }
      const rows = [...map.values()].sort((a, b) => b.shopV.plus(b.onlineV).cmp(a.shopV.plus(a.onlineV)))
        .map((r) => [r.no, r.name, r.mat, n2(r.shopM), n2(r.shopV), n2(r.onlineM), n2(r.onlineV), r.returned, n2(r.shopV.plus(r.onlineV))]);
      return { title: REPORTS["sales-article"], columns: ["Article no", "Name", "Material", "Shop meters", "Shop value (taxable)", "Online meters", "Online value", "Units returned", "Total value"], rows };
    }
    case "channels": {
      const orders = await prisma.channelOrder.findMany({
        where: { orderedAt: { gte: start, lt: end } }, include: { channel: true, lines: { include: { channelSku: { include: { article: true } } } } },
        orderBy: { orderedAt: "asc" },
      });
      const rows = orders.flatMap((o) => o.lines.map((l) => [
        ist(o.orderedAt), o.channel.name, o.platformOrderId, l.platformSku, l.channelSku?.article.articleNo ?? "UNMAPPED", l.qty, n2(l.meters), n2(l.price), o.status, [o.buyerCity, o.buyerState].filter(Boolean).join(", "),
      ]));
      return { title: REPORTS.channels, columns: ["Date", "Channel", "Order ID", "SKU", "Article no", "Qty", "Meters", "Price", "Status", "Ship to"], rows };
    }
    case "pnl": {
      const p = await profitAndLoss(start, end);
      const rows: (string | number)[][] = [
        ["Shop and wholesale sales", n2(p.counterSales)],
        ["Marketplace sales (without GST)", n2(p.onlineSales)],
        [`Cost of cloth sold (${n2(p.metersSold)} m)`, -n2(p.costOfCloth)],
        ["Gross profit", n2(p.grossProfit)],
        ["Other income", n2(p.otherIncome)],
        ...p.expenses.map((e) => [e.category, -n2(e.amount)]),
        ["Damaged cloth written off", -n2(p.writeOffs)],
      ];
      return { title: REPORTS.pnl, columns: ["Line", "Amount (Rs)"], rows, totals: [p.netProfit.gte(0) ? "Net profit" : "Net loss", n2(p.netProfit)] };
    }
    case "cashbook": {
      const b = await cashBook(start, end);
      const rows = [...b.lines].reverse().map((l) => [
        ist(l.date), l.what, l.who ?? "", l.mode, l.reference ?? "", l.direction === "IN" ? n2(l.amount) : "", l.direction === "OUT" ? n2(l.amount) : "",
      ]);
      return { title: REPORTS.cashbook, columns: ["Date", "What", "Who", "Mode", "Reference", "In", "Out"], rows, totals: ["Total", "", "", "", "", n2(b.moneyIn), n2(b.moneyOut)] };
    }
  }
}

export function toCsv(rep: Report) {
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [rep.columns, ...rep.rows, ...(rep.totals ? [rep.totals] : [])].map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}
