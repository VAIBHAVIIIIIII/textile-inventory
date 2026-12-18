// End-to-end stock flows against a real database. They add their own test records, so point
// DATABASE_URL at a throwaway database and run with RUN_DB_TESTS=1 (npm run test:db).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { d } from "../src/lib/decimal";
import { metersOnRack, transferStock, adjustStock, StockError } from "../src/lib/services/stock";
import { createPurchase, createSale, partyBalances } from "../src/lib/services/invoices";
import { addCashEntry, cashBook, profitAndLoss } from "../src/lib/services/money";
import { upsertOrders, applyPendingForSku, inspectReturn, importReturnsFromRows } from "../src/lib/channels/importer";

const run = process.env.RUN_DB_TESTS === "1";
const tag = `T${Date.now().toString(36).toUpperCase()}`;
after(() => prisma.$disconnect());

test("purchase, transfer, sale, marketplace order, cancel, return", { skip: !run && "set RUN_DB_TESTS=1" }, async () => {
  const mat = await prisma.materialType.upsert({ where: { name: "Test cloth" }, create: { name: "Test cloth" }, update: {} });
  const art = await prisma.article.create({ data: { articleNo: `${tag}-A`, name: "Test article", materialTypeId: mat.id, ratePerM: 100, gstRate: 5 } });
  const [r1, r2] = await Promise.all([
    prisma.rack.create({ data: { rackNo: `${tag}-R1` } }), prisma.rack.create({ data: { rackNo: `${tag}-R2` } }),
  ]);
  const supplier = await prisma.party.create({ data: { name: `${tag} Mills`, type: "SUPPLIER", state: "Gujarat" } });
  const customer = await prisma.party.create({ data: { name: `${tag} Tailor`, type: "CUSTOMER", state: "Rajasthan" } });

  // Buy 100 m onto rack 1
  await createPurchase({ partyId: supplier.id, supplierInvoiceNo: `${tag}/1`, lines: [{ articleId: art.id, rackId: r1.id, meters: 100, ratePerM: 60 }] });
  assert.equal((await metersOnRack(art.id, r1.id)).toNumber(), 100);
  await assert.rejects(createPurchase({ partyId: supplier.id, supplierInvoiceNo: `${tag}/1`, lines: [{ articleId: art.id, rackId: r1.id, meters: 1, ratePerM: 60 }] }), StockError);

  // Move 30 m to rack 2; moving more than is there fails
  await transferStock({ articleId: art.id, fromRackId: r1.id, toRackId: r2.id, meters: 30 });
  await assert.rejects(transferStock({ articleId: art.id, fromRackId: r2.id, toRackId: r1.id, meters: 31 }), StockError);

  // Sell 20 m from rack 2 to an out-of-state customer: IGST, rounded total, customer owes the total
  const sale = await createSale({ partyId: customer.id, lines: [{ articleId: art.id, rackId: r2.id, meters: 20.5, ratePerM: 99 }] });
  assert.equal(sale.igst.toString(), "101.48");
  assert.equal(sale.cgst.toNumber(), 0);
  assert.equal(sale.total.toNumber(), 2131);
  assert.equal((await metersOnRack(art.id, r2.id)).toNumber(), 9.5);
  assert.equal((await partyBalances([customer.id])).get(customer.id)?.toNumber(), 2131);
  await assert.rejects(createSale({ partyId: customer.id, lines: [{ articleId: art.id, rackId: r2.id, meters: 10, ratePerM: 99 }] }), StockError);

  // A marketplace order for a SKU nobody mapped yet takes no stock...
  const ch = await prisma.channel.upsert({ where: { code: `${tag}` }, create: { code: tag, name: "Test shop", defaultRackId: r1.id }, update: {} });
  const order = { platformOrderId: `${tag}-O1`, orderedAt: new Date(), status: "SHIPPED" as const, rawStatus: "Shipped",
    lines: [{ lineKey: "1", sku: `${tag}-SKU`, qty: 2, price: 500 }] };
  const res = await upsertOrders(ch.id, [order], { source: "import" });
  assert.deepEqual([...res.unmapped], [`${tag}-SKU`]);
  assert.equal((await metersOnRack(art.id, r1.id)).toNumber(), 70);
  // ...until the SKU is mapped (2.5 m a unit), then the waiting line catches up from the dispatch rack
  const sku = await prisma.channelSku.create({ data: { channelId: ch.id, platformSku: `${tag}-SKU`, articleId: art.id, metersPerUnit: 2.5 } });
  assert.equal(await applyPendingForSku(sku.id), 1);
  assert.equal((await metersOnRack(art.id, r1.id)).toNumber(), 65);
  // Importing the same order again changes nothing
  await upsertOrders(ch.id, [order], { source: "import" });
  assert.equal((await metersOnRack(art.id, r1.id)).toNumber(), 65);
  // Cancelling puts the meters back
  await upsertOrders(ch.id, [{ ...order, status: "CANCELLED", rawStatus: "Cancelled" }], { source: "import" });
  assert.equal((await metersOnRack(art.id, r1.id)).toNumber(), 70);

  // A second order comes back: one unit is fine and goes to rack 2
  const o2 = { ...order, platformOrderId: `${tag}-O2`, status: "DELIVERED" as const, rawStatus: "Delivered" };
  await upsertOrders(ch.id, [o2], { source: "import" });
  assert.equal((await metersOnRack(art.id, r1.id)).toNumber(), 65);
  const ret = await importReturnsFromRows({ channelId: ch.id, fileName: "t.csv", mapping: { orderId: "o", qty: "q", returnId: "r" },
    rows: [{ o: `${tag}-O2`, q: "1", r: `${tag}-RET` }] });
  assert.equal(ret.created, 1);
  const r = await prisma.return.findFirstOrThrow({ where: { platformReturnId: `${tag}-RET` } });
  await inspectReturn({ returnId: r.id, condition: "GOOD", rackId: r2.id });
  assert.equal((await metersOnRack(art.id, r2.id)).toNumber(), 12);
  await assert.rejects(inspectReturn({ returnId: r.id, condition: "GOOD", rackId: r2.id }), StockError);
  // The returned order stays returned even if an older orders report says delivered
  await upsertOrders(ch.id, [o2], { source: "import" });
  assert.equal((await prisma.channelOrder.findFirstOrThrow({ where: { platformOrderId: `${tag}-O2` } })).status, "RETURNED");

  // Damage write-off can't go below zero
  await assert.rejects(adjustStock({ articleId: art.id, rackId: r2.id, meters: 50, type: "DAMAGE" }), StockError);
  await adjustStock({ articleId: art.id, rackId: r2.id, meters: 2, type: "DAMAGE" });
  assert.equal((await metersOnRack(art.id, r2.id)).toNumber(), 10);
  assert.ok(d(0).isZero());
});

test("mill bill with freight matches the mill's GST and total", { skip: !run && "set RUN_DB_TESTS=1" }, async () => {
  // Two lines at ₹160/m plus ₹59.36 freight and insurance, same state: the mill's own bill came to
  // CGST 743.48 + SGST 743.48 and ₹31,226 after a −0.32 round off.
  const mat = await prisma.materialType.upsert({ where: { name: "Test cloth" }, create: { name: "Test cloth" }, update: {} });
  const art = await prisma.article.create({ data: { articleNo: `${tag}-FR`, name: "Cotton tencel", materialTypeId: mat.id, ratePerM: 200, gstRate: 5 } });
  const rack = await prisma.rack.create({ data: { rackNo: `${tag}-FR1` } });
  const mill = await prisma.party.create({ data: { name: `${tag} Cottons`, type: "SUPPLIER", state: process.env.SHOP_STATE || "Gujarat" } });
  const inv = await createPurchase({
    partyId: mill.id, supplierInvoiceNo: `${tag}/FR`, freight: 59.36, transporter: "GPT", lrNo: "LR1", packages: 3,
    lines: [{ articleId: art.id, rackId: rack.id, meters: 91.5, ratePerM: 160 }, { articleId: art.id, rackId: rack.id, meters: 94, ratePerM: 160 }],
  });
  assert.equal(inv.subtotal.toString(), "29739.36");
  assert.equal(inv.cgst.toString(), "743.48");
  assert.equal(inv.sgst.toString(), "743.48");
  assert.equal(inv.roundOff.toString(), "-0.32");
  assert.equal(inv.total.toNumber(), 31226);
  assert.equal((await metersOnRack(art.id, rack.id)).toNumber(), 185.5);
});

test("packing list bills become purchases with their rolls, once", { skip: !run && "set RUN_DB_TESTS=1" }, async () => {
  const { readFileSync } = await import("node:fs");
  const path = await import("node:path");
  const { readGrid } = await import("../src/lib/purchases/grid");
  const { parsePackingList, groupByDesign } = await import("../src/lib/purchases/packingList");
  const { commitPackingList } = await import("../src/lib/services/packing");
  const list = parsePackingList(await readGrid("x.csv", readFileSync(path.join(__dirname, "..", "samples", "mill-packing-list.csv"))));
  // Make the design refs and roll nos. unique to this run.
  for (const doc of list.docs) {
    doc.invoiceNo = `${tag}-${doc.invoiceNo}`;
    for (const r of doc.rolls) { r.designRef = `${tag}-${r.designRef}`; r.rollNo = `${tag}-${r.rollNo}`; }
  }
  const mat = await prisma.materialType.upsert({ where: { name: "Test cloth" }, create: { name: "Test cloth" }, update: {} });
  const [rA, rB] = await Promise.all([prisma.rack.create({ data: { rackNo: `${tag}-PA` } }), prisma.rack.create({ data: { rackNo: `${tag}-PB` } })]);
  const refs = [...new Set(list.docs.flatMap((d) => d.rolls.map((r) => r.designRef)))];
  const input = {
    fileName: "mill-packing-list.csv",
    supplier: { create: { name: `${tag} Weaving`, gstin: null, state: "Gujarat" } },
    designs: refs.map((ref) => ({ designRef: ref, articleId: null, create: { name: `Shirting ${ref}`, materialTypeId: mat.id, saleRatePerM: 150, blend: "Cotton 100%" } })),
    docs: list.docs.map((d, i) => ({
      invoiceNo: d.invoiceNo, date: d.date, orderNo: d.orderNo, include: true, rolls: d.rolls,
      rows: groupByDesign(d.rolls).map((g) => ({ designRef: g.designRef, ratePerM: i === 0 ? 120 : 90, rackId: i === 0 ? rA.id : rB.id })),
    })),
  };
  const first = await commitPackingList(input, null);
  assert.deepEqual(first.results.map((r) => r.status), ["created", "created"]);
  const rolls = await prisma.roll.findMany({ where: { supplierId: first.supplierId } });
  assert.equal(rolls.length, 10);
  assert.ok(rolls.every((r) => r.status === "IN_STOCK"));
  const art = await prisma.article.findFirstOrThrow({ where: { articleNo: `${tag}-SW3105-01` } });
  assert.equal(art.supplierCode, `${tag}-SW3105-01`);
  assert.equal((await metersOnRack(art.id, rA.id)).toNumber(), 247);
  assert.equal((await metersOnRack(art.id, rB.id)).toNumber(), 60);
  const bill1 = await prisma.invoice.findFirstOrThrow({ where: { id: first.results[0].invoiceId }, include: { lines: true } });
  assert.equal(bill1.subtotal.toNumber(), 442 * 120);
  assert.equal(bill1.packages, 6);
  assert.equal(bill1.poNo, "88120");
  // A line per design and lot keeps lots apart in stock
  assert.equal(bill1.lines.length, 3);

  // The same file again adds nothing
  const again = await commitPackingList({ ...input, supplier: { partyId: first.supplierId } }, null);
  assert.deepEqual(again.results.map((r) => r.status), ["skipped", "skipped"]);
  assert.equal(await prisma.roll.count({ where: { supplierId: first.supplierId } }), 10);
  assert.equal((await metersOnRack(art.id, rA.id)).toNumber(), 247);
});

test("grades priced apart, rates remembered per supplier, rolls on a hand-entered bill", { skip: !run && "set RUN_DB_TESTS=1" }, async () => {
  const { readFileSync } = await import("node:fs");
  const path = await import("node:path");
  const { readGrid } = await import("../src/lib/purchases/grid");
  const { parsePackingList, groupByDesign } = await import("../src/lib/purchases/packingList");
  const { commitPackingList } = await import("../src/lib/services/packing");
  const g = `${tag}G`;
  const list = parsePackingList(await readGrid("x.csv", readFileSync(path.join(__dirname, "..", "samples", "mill-packing-list.csv"))));
  const doc = list.docs[0];
  doc.invoiceNo = `${g}-${doc.invoiceNo}`;
  for (const r of doc.rolls) { r.designRef = `${g}-${r.designRef}`; r.rollNo = `${g}-${r.rollNo}`; }
  const graded = `${g}-SW3105-01`;
  const mat = await prisma.materialType.upsert({ where: { name: "Test cloth" }, create: { name: "Test cloth" }, update: {} });
  const rack = await prisma.rack.create({ data: { rackNo: `${g}-R` } });
  const refs = [...new Set(doc.rolls.map((r) => r.designRef))];

  // SW3105-01 has a grade 2 roll (41 m) that the mill charges less for.
  const res = await commitPackingList({
    fileName: "x.csv",
    supplier: { create: { name: `${g} Mills`, gstin: null, state: "Gujarat" } },
    designs: refs.map((ref) => ({ designRef: ref, articleId: null, create: { name: ref, materialTypeId: mat.id, saleRatePerM: 150, blend: null } })),
    docs: [{
      invoiceNo: doc.invoiceNo, date: doc.date, orderNo: doc.orderNo, include: true, rolls: doc.rolls,
      rows: groupByDesign(doc.rolls).flatMap((x) => x.designRef === graded
        ? [{ designRef: x.designRef, grade: "1", ratePerM: 120, rackId: rack.id }, { designRef: x.designRef, grade: "2", ratePerM: 80, rackId: rack.id }]
        : [{ designRef: x.designRef, ratePerM: 120, rackId: rack.id }]),
    }],
  }, null);
  assert.equal(res.results[0].status, "created");
  const bill = await prisma.invoice.findFirstOrThrow({ where: { id: res.results[0].invoiceId }, include: { lines: true } });
  assert.equal(bill.subtotal.toNumber(), (442 - 41) * 120 + 41 * 80);
  assert.equal(bill.lines.length, 4);
  assert.deepEqual(bill.lines.filter((l) => l.grade).map((l) => [l.grade, l.ratePerM.toNumber()]).sort(), [["1", 120], ["2", 80]]);

  const art = await prisma.article.findFirstOrThrow({ where: { articleNo: graded } });
  const rates = await prisma.supplierRate.findMany({ where: { partyId: res.supplierId, articleId: art.id }, orderBy: { grade: "asc" } });
  assert.deepEqual(rates.map((r) => [r.grade, r.ratePerM.toNumber()]), [["1", 120], ["2", 80]]);

  // A hand-written bill with rolls: the rolls are recorded and must add up to the line.
  await createPurchase({
    partyId: res.supplierId, supplierInvoiceNo: `${g}/HAND`,
    lines: [{ articleId: art.id, rackId: rack.id, meters: 70.5, ratePerM: 118, lotNo: "L9", grade: "1" }],
    rolls: [
      { rollNo: `${g}-H1`, articleId: art.id, rackId: rack.id, lotNo: "L9", grade: "1", meters: 40 },
      { rollNo: `${g}-H2`, articleId: art.id, rackId: rack.id, lotNo: "L9", grade: "1", meters: 30.5 },
    ],
  });
  assert.equal(await prisma.roll.count({ where: { rollNo: { in: [`${g}-H1`, `${g}-H2`] } } }), 2);
  assert.equal((await prisma.supplierRate.findFirstOrThrow({ where: { partyId: res.supplierId, articleId: art.id, grade: "1" } })).ratePerM.toNumber(), 118);
  await assert.rejects(createPurchase({
    partyId: res.supplierId, supplierInvoiceNo: `${g}/BAD`,
    lines: [{ articleId: art.id, rackId: rack.id, meters: 50, ratePerM: 118 }],
    rolls: [{ rollNo: `${g}-H3`, articleId: art.id, rackId: rack.id, meters: 40 }],
  }), /add up to 40 m but the line says 50 m/);
});

test("profit and loss and cash book for a month", { skip: !run && "set RUN_DB_TESTS=1" }, async () => {
  // Everything happens in one January far in the future, picked per run, so earlier runs and the demo data stay out of the sums.
  const year = 2100 + Math.floor(Math.random() * 7000);
  const day = (n: number) => new Date(Date.UTC(year, 0, n, 6, 30));
  const start = new Date(Date.UTC(year, 0, 1) - 330 * 60000), end = new Date(Date.UTC(year, 1, 1) - 330 * 60000);
  const mat = await prisma.materialType.upsert({ where: { name: "Test cloth" }, create: { name: "Test cloth" }, update: {} });
  const art = await prisma.article.create({ data: { articleNo: `${tag}-PL`, name: "P&L article", materialTypeId: mat.id, ratePerM: 150, gstRate: 5 } });
  const rack = await prisma.rack.create({ data: { rackNo: `${tag}-PL` } });
  const supplier = await prisma.party.create({ data: { name: `${tag} PL Mills`, type: "SUPPLIER", state: "Gujarat" } });
  const customer = await prisma.party.create({ data: { name: `${tag} PL Tailor`, type: "CUSTOMER", state: "Gujarat" } });

  // Buy 100 m at 80 plus 200 freight: the cloth costs 82 a meter
  await createPurchase({ partyId: supplier.id, supplierInvoiceNo: `${tag}/PL`, date: day(3), freight: 200, lines: [{ articleId: art.id, rackId: rack.id, meters: 100, ratePerM: 80 }] });
  // Sell 40 m at 150 (6,000 without GST)
  const sale = await createSale({ partyId: customer.id, date: day(10), lines: [{ articleId: art.id, rackId: rack.id, meters: 40, ratePerM: 150 }] });
  // Write off 5 m that got damaged
  await adjustStock({ articleId: art.id, rackId: rack.id, meters: 5, type: "DAMAGE", at: day(12) });
  await addCashEntry({ direction: "OUT", category: "Rent", amount: 1500, date: day(5), mode: "Bank" });
  await addCashEntry({ direction: "OUT", category: "Owner drawings", amount: 999, date: day(6) });
  await addCashEntry({ direction: "IN", category: "Other income", amount: 100, date: day(7) });
  await assert.rejects(addCashEntry({ direction: "IN", category: "Rent", amount: 10 }), /category/);
  await assert.rejects(addCashEntry({ direction: "OUT", category: "Rent", amount: 0 }), /above zero/);

  const p = await profitAndLoss(start, end);
  assert.equal(p.counterSales.toNumber(), 6000);
  assert.equal(p.metersSold.toNumber(), 40);
  assert.equal(p.costOfCloth.toNumber(), 3280);
  assert.equal(p.grossProfit.toNumber(), 2720);
  assert.equal(p.writeOffs.toNumber(), 410);
  assert.deepEqual(p.expenses.map((e) => [e.category, e.amount.toNumber()]), [["Rent", 1500]]); // drawings aren't an expense
  assert.equal(p.netProfit.toNumber(), 2720 + 100 - 1500 - 410);

  const b = await cashBook(start, end);
  assert.equal(b.moneyIn.toNumber(), 100);
  assert.equal(b.moneyOut.toNumber(), 1500 + 999);
  assert.equal(b.byMode.find((m) => m.mode === "Bank")?.out.toNumber(), 1500);
  assert.ok(sale.total.toNumber() > 0);
});
