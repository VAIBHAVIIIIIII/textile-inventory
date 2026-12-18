// Demo data: a small textile shop in Surat that also sells on Amazon, Flipkart and Meesho.
// Everything goes through the same services the app uses, so stock always adds up.
import bcrypt from "bcryptjs";
import type { Article, Rack } from "@prisma/client";
import { prisma } from "../src/lib/db";
import { createPurchase, createSale, recordPayment } from "../src/lib/services/invoices";
import { commitPackingList } from "../src/lib/services/packing";
import { readGrid } from "../src/lib/purchases/grid";
import { parsePackingList, groupByDesign } from "../src/lib/purchases/packingList";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { transferStock } from "../src/lib/services/stock";
import { upsertOrders, inspectReturn, importReturnsFromRows, type NormalizedOrder } from "../src/lib/channels/importer";

let seed = 20261217;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
// n days ago at the given IST hour (never in the future).
const daysAgo = (n: number, hour = 11) => {
  const ist = new Date(Date.now() + 330 * 60000);
  const dt = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - n, hour, 0, 0) - 330 * 60000);
  return dt.getTime() > Date.now() ? new Date(Date.now() - (n + 1) * 60000) : dt;
};

async function main() {
  console.log("Clearing old data…");
  await prisma.$executeRawUnsafe(`TRUNCATE "CashEntry","SupplierRate","Roll","QueryNote","Query","Return","ChannelOrderLine","ChannelOrder","ImportBatch","ChannelSku","Channel",
    "Payment","InvoiceLine","Invoice","StockMovement","Party","Article","MaterialType","Rack","User" RESTART IDENTITY CASCADE`);

  const [owner, staff] = await Promise.all([
    prisma.user.create({ data: { name: "Rakesh Agarwal", email: "owner@demo.in", passwordHash: await bcrypt.hash("owner123", 10), role: "OWNER" } }),
    prisma.user.create({ data: { name: "Sunil (counter)", email: "staff@demo.in", passwordHash: await bcrypt.hash("staff123", 10), role: "STAFF" } }),
  ]);

  const materials = Object.fromEntries(
    await Promise.all(
      ["Cotton", "Rayon", "Georgette", "Silk", "Chiffon", "Linen", "Crepe", "Polyester"].map(async (name) => [
        name, await prisma.materialType.create({ data: { name } }),
      ]),
    ),
  );

  const racks: Rack[] = [];
  for (let i = 1; i <= 10; i++) {
    racks.push(await prisma.rack.create({
      data: {
        rackNo: `R-${String(i).padStart(2, "0")}`,
        location: i <= 4 ? `Ground floor, bay ${String.fromCharCode(64 + i)}` : i <= 8 ? `First floor, bay ${String.fromCharCode(60 + i)}` : "Dispatch room",
        capacityM: i <= 8 ? 1500 : 800,
      },
    }));
  }

  const articleDefs: [string, string, string, string, number, number, number, string, number][] = [
    // articleNo, name, material, colour, width, sale rate, purchase rate, hsn, min stock
    ["CT-101", "Cotton cambric", "Cotton", "White", 44, 95, 68, "5208", 150],
    ["CT-102", "Cotton mulmul print", "Cotton", "Indigo floral", 44, 120, 84, "5208", 120],
    ["CT-115", "Cotton slub", "Cotton", "Mustard", 58, 140, 98, "5208", 300],
    ["RY-205", "Rayon printed", "Rayon", "Floral red", 44, 110, 76, "5516", 150],
    ["RY-210", "Rayon slub plain", "Rayon", "Bottle green", 44, 98, 70, "5516", 100],
    ["GG-310", "Georgette plain", "Georgette", "Peach", 44, 160, 115, "5407", 120],
    ["GG-318", "Georgette sequin", "Georgette", "Black", 44, 420, 310, "5407", 60],
    ["SL-402", "Banarasi silk", "Silk", "Maroon", 44, 650, 470, "5007", 150],
    ["SL-410", "Art silk jacquard", "Silk", "Royal blue", 44, 280, 195, "5407", 80],
    ["CH-120", "Chiffon plain", "Chiffon", "Navy", 44, 130, 90, "5407", 100],
    ["LN-501", "Linen blend", "Linen", "Beige", 58, 260, 185, "5309", 80],
    ["CR-601", "Crepe digital print", "Crepe", "Multicolour", 44, 175, 122, "5407", 100],
    ["PL-701", "Poly satin", "Polyester", "Champagne", 44, 85, 58, "5407", 150],
    ["PL-705", "Poly organza", "Polyester", "Ivory", 44, 115, 80, "5407", 80],
  ];
  const articles: Article[] = [];
  for (const [articleNo, name, mat, colour, width, rate, prate, hsn, min] of articleDefs) {
    articles.push(await prisma.article.create({
      data: {
        articleNo, name, materialTypeId: materials[mat].id, colour, widthIn: width, ratePerM: rate,
        purchaseRatePerM: prate, hsnCode: hsn, gstRate: 5, minStockM: min,
      },
    }));
  }
  const art = (no: string) => articles.find((a) => a.articleNo === no)!;

  const p = (data: Parameters<typeof prisma.party.create>[0]["data"]) => prisma.party.create({ data });
  const suppliers = [
    await p({ type: "SUPPLIER", name: "Shree Ganesh Fabrics", phone: "+91 98250 11223", gstin: "24AAKFS1234L1Z2", address: "Ring Road, Surat", state: "Gujarat" }),
    await p({ type: "SUPPLIER", name: "Mehta Weaving Mills", phone: "+91 99090 44556", gstin: "24AABCM5678K1Z9", address: "Narol, Ahmedabad", state: "Gujarat" }),
    await p({ type: "SUPPLIER", name: "Kashi Silk House", phone: "+91 94150 77889", gstin: "09AAGPK4321M1Z4", address: "Chowk, Varanasi", state: "Uttar Pradesh" }),
  ];
  const customers = [
    await p({ type: "CUSTOMER", name: "Cash customer", state: "Gujarat" }),
    await p({ type: "CUSTOMER", name: "Patel Tailors", phone: "+91 98980 22334", address: "Adajan, Surat", state: "Gujarat" }),
    await p({ type: "CUSTOMER", name: "Sharma Boutique", phone: "+91 98290 55667", gstin: "08ABCPS9876F1Z1", address: "C-Scheme, Jaipur", state: "Rajasthan" }),
    await p({ type: "CUSTOMER", name: "Noor Fashion Studio", phone: "+91 98200 99001", gstin: "27AAQFN2468H1Z7", address: "Bandra West, Mumbai", state: "Maharashtra" }),
    await p({ type: "BOTH", name: "Vikas Textiles", phone: "+91 97370 33445", gstin: "24AAEFV1357Q1Z3", address: "Salabatpura, Surat", state: "Gujarat", openingBalance: 4500 }),
  ];

  console.log("Purchases…");
  const rackFor = (i: number) => racks[i % 8];
  const buy = async (supplier: (typeof suppliers)[number], billNo: string, day: number, lines: [string, number, number][]) =>
    createPurchase({
      partyId: supplier.id, supplierInvoiceNo: billNo, date: daysAgo(day, 12), userId: owner.id,
      lines: lines.map(([no, meters, rackIdx]) => ({
        articleId: art(no).id, rackId: rackFor(rackIdx).id, meters, ratePerM: art(no).purchaseRatePerM!.toString(),
        lotNo: `L${day}${rackIdx}`,
      })),
    });
  const b1 = await buy(suppliers[0], "SGF/2627/0881", 58, [["CT-101", 600, 0], ["CT-102", 450, 0], ["CT-115", 300, 1], ["RY-205", 700, 2], ["RY-210", 400, 2]]);
  const b2 = await buy(suppliers[1], "MWM-4471", 52, [["GG-310", 500, 3], ["GG-318", 150, 3], ["CH-120", 400, 4], ["CR-601", 450, 5], ["PL-701", 650, 6], ["PL-705", 300, 6]]);
  const b3 = await buy(suppliers[2], "KSH/1192", 45, [["SL-402", 160, 7], ["SL-410", 300, 7], ["LN-501", 260, 5]]);
  const b4 = await buy(suppliers[0], "SGF/2627/0954", 21, [["RY-205", 350, 1], ["GG-310", 220, 4], ["CT-101", 250, 0]]);
  await recordPayment({ partyId: suppliers[0].id, direction: "OUT", amount: b1.total.toString(), date: daysAgo(50), mode: "Bank", reference: "NEFT 5520193", invoiceId: b1.id });
  await recordPayment({ partyId: suppliers[1].id, direction: "OUT", amount: 50000, date: daysAgo(40), mode: "Cheque", reference: "Chq 004412", invoiceId: b2.id });
  await recordPayment({ partyId: suppliers[2].id, direction: "OUT", amount: b3.total.toString(), date: daysAgo(30), mode: "Bank", invoiceId: b3.id });
  void b4;

  // Ready stock for marketplace parcels sits in the dispatch room.
  await transferStock({ articleId: art("RY-205").id, fromRackId: racks[2].id, toRackId: racks[9].id, meters: 150, userId: staff.id, note: "For online orders" });
  await transferStock({ articleId: art("GG-310").id, fromRackId: racks[3].id, toRackId: racks[9].id, meters: 120, userId: staff.id, note: "For online orders" });
  await transferStock({ articleId: art("CH-120").id, fromRackId: racks[4].id, toRackId: racks[9].id, meters: 60, userId: staff.id, note: "For online orders" });

  console.log("Counter and wholesale sales…");
  const saleSpecs: [number, number, [string, number][], number, string][] = [
    [28, 1, [["CT-101", 40], ["RY-205", 25]], 1, "UPI"],
    [26, 2, [["GG-310", 60], ["CR-601", 45], ["CH-120", 30]], 0, "Bank"],
    [24, 0, [["PL-701", 12.5]], 1, "Cash"],
    [22, 3, [["SL-402", 18], ["SL-410", 35], ["GG-318", 20]], 0.5, "Bank"],
    [19, 4, [["CT-102", 80], ["RY-210", 60]], 1, "UPI"],
    [17, 0, [["CT-115", 6], ["LN-501", 4.5]], 1, "Cash"],
    [14, 1, [["RY-205", 55], ["PL-705", 30]], 0, "UPI"],
    [12, 2, [["CR-601", 70], ["GG-310", 40]], 1, "Bank"],
    [9, 0, [["CH-120", 8], ["CT-101", 5]], 1, "Cash"],
    [7, 3, [["LN-501", 50], ["SL-410", 40]], 0, "Bank"],
    [5, 1, [["CT-101", 60], ["CT-115", 40]], 0.6, "UPI"],
    [3, 4, [["PL-701", 120], ["PL-705", 45]], 0, "Bank"],
    [1, 0, [["GG-318", 3], ["SL-402", 5.5]], 1, "UPI"],
    [0, 2, [["RY-210", 35], ["CT-102", 40]], 0, "Bank"],
    [0, 0, [["CT-101", 3.5], ["RY-205", 2.5]], 1, "Cash"],
  ];
  for (const [day, custIdx, lines, paidShare, mode] of saleSpecs) {
    const alloc: { articleId: number; rackId: number; meters: number; ratePerM: string }[] = [];
    for (const [no, meters] of lines) {
      const a = art(no);
      const rows = await prisma.stockMovement.groupBy({ by: ["rackId"], where: { articleId: a.id, rackId: { not: racks[9].id } }, _sum: { meters: true } });
      const best = rows.sort((x, y) => Number(y._sum.meters) - Number(x._sum.meters))[0];
      alloc.push({ articleId: a.id, rackId: best.rackId, meters, ratePerM: a.ratePerM.toString() });
    }
    const inv = await createSale({ partyId: customers[custIdx].id, date: daysAgo(day, 13 + (day % 5)), lines: alloc, userId: day % 2 ? staff.id : owner.id });
    if (paidShare > 0) {
      await recordPayment({
        partyId: customers[custIdx].id, direction: "IN", amount: (Number(inv.total) * paidShare).toFixed(0),
        date: daysAgo(Math.max(day - 1, 0)), mode, invoiceId: inv.id,
      });
    }
  }

  console.log("Marketplace channels and orders…");
  const channels = {
    AMAZON: await prisma.channel.create({ data: { code: "AMAZON", name: "Amazon", connection: "IMPORT", defaultRackId: racks[9].id } }),
    FLIPKART: await prisma.channel.create({ data: { code: "FLIPKART", name: "Flipkart", connection: "IMPORT", defaultRackId: racks[9].id } }),
    MEESHO: await prisma.channel.create({ data: { code: "MEESHO", name: "Meesho", connection: "IMPORT", defaultRackId: racks[9].id } }),
  };
  const skuDefs: [keyof typeof channels, string, string, string, number, number][] = [
    ["AMAZON", "SUIT-RY205-RED", "Rayon printed unstitched suit fabric, red floral, 2.5 m", "RY-205", 2.5, 549],
    ["AMAZON", "SAREE-GG310-PCH", "Plain georgette saree fabric, peach, 5.5 m", "GG-310", 5.5, 899],
    ["AMAZON", "DUP-CH120-NVY", "Chiffon dupatta length, navy, 2.25 m", "CH-120", 2.25, 349],
    ["FLIPKART", "FK-RY205-SUIT", "Rayon floral suit piece 2.5 m", "RY-205", 2.5, 529],
    ["FLIPKART", "FK-GG310-SAREE", "Georgette saree peach", "GG-310", 5.5, 879],
    ["FLIPKART", "FK-CT102-KURTI", "Mulmul kurti fabric 2 m", "CT-102", 2, 299],
    ["MEESHO", "MSH-RY205-25", "Rayon suit material", "RY-205", 2.5, 449],
    ["MEESHO", "MSH-CH120-DUP", "Navy chiffon dupatta", "CH-120", 2.25, 279],
    ["MEESHO", "MSH-PL701-3M", "Satin fabric 3 m", "PL-701", 3, 259],
  ];
  const skus = [];
  for (const [ch, platformSku, title, no, mpu] of skuDefs) {
    skus.push(await prisma.channelSku.create({
      data: { channelId: channels[ch].id, platformSku, title, articleId: art(no).id, metersPerUnit: mpu, rackId: racks[9].id },
    }));
  }
  const cities: [string, string][] = [["Pune", "Maharashtra"], ["Jaipur", "Rajasthan"], ["Lucknow", "Uttar Pradesh"], ["Kolkata", "West Bengal"],
    ["Bengaluru", "Karnataka"], ["Indore", "Madhya Pradesh"], ["Hyderabad", "Telangana"], ["Patna", "Bihar"], ["Ahmedabad", "Gujarat"], ["Chennai", "Tamil Nadu"]];
  const prefixes = { AMAZON: () => `408-${Math.floor(1e6 + rand() * 9e6)}-${Math.floor(1e6 + rand() * 9e6)}`,
    FLIPKART: () => `OD${Math.floor(1e14 + rand() * 9e14)}`, MEESHO: () => `${Math.floor(1e11 + rand() * 9e11)}_1` };

  const returnedLines: { channel: keyof typeof channels; orderId: string; sku: string; kind: string; reason: string }[] = [];
  for (const ch of Object.keys(channels) as (keyof typeof channels)[]) {
    const chSkus = skuDefs.filter((s) => s[0] === ch);
    const orders: NormalizedOrder[] = [];
    const n = ch === "MEESHO" ? 26 : ch === "AMAZON" ? 18 : 16;
    for (let i = 0; i < n; i++) {
      const day = Math.floor(rand() * 30);
      const s = pick(chSkus);
      const qty = rand() < 0.15 ? 2 : 1;
      const r = rand();
      const status = day > 6 ? (r < 0.08 ? "CANCELLED" : r < 0.32 ? "RETURNED" : "DELIVERED") : day > 2 ? (r < 0.1 ? "CANCELLED" : "SHIPPED") : "PENDING";
      const [city, state] = pick(cities);
      const id = prefixes[ch]();
      orders.push({
        platformOrderId: id, orderedAt: daysAgo(day, 9 + Math.floor(rand() * 12)), status: status as NormalizedOrder["status"],
        rawStatus: status === "RETURNED" ? (rand() < 0.5 ? "RTO" : "Customer return") : status, buyerCity: city, buyerState: state,
        lines: [{ lineKey: s[1], sku: s[1], title: s[2], qty, price: s[5] * qty }],
      });
      if (status === "RETURNED") {
        returnedLines.push({ channel: ch, orderId: id, sku: s[1], kind: orders[i].rawStatus!,
          reason: pick(["Colour different from picture", "Fabric quality not as expected", "Size/length short", "Customer not available", "Damaged in transit"]) });
      }
    }
    // One order with a SKU that isn't mapped yet, to show the mapping flow.
    if (ch === "FLIPKART") {
      orders.push({ platformOrderId: prefixes.FLIPKART(), orderedAt: daysAgo(1, 15), status: "PENDING", buyerCity: "Nagpur", buyerState: "Maharashtra",
        lines: [{ lineKey: "FK-LN501-SHIRT", sku: "FK-LN501-SHIRT", title: "Linen shirt fabric 1.6 m beige", qty: 1, price: 499 }] });
    }
    await upsertOrders(channels[ch].id, orders, { source: "demo", userId: staff.id });
    await prisma.channel.update({ where: { id: channels[ch].id }, data: { lastSyncedAt: daysAgo(0, 9) } });
  }

  // Returns reports add reasons to the returns found in the order reports; inspect some of them.
  for (const ch of Object.keys(channels) as (keyof typeof channels)[]) {
    const rows = returnedLines.filter((r) => r.channel === ch).map((r, i) => ({
      "Order ID": r.orderId, SKU: r.sku, "Return ID": `${ch.slice(0, 2)}RET${1000 + i}`, Quantity: "1",
      "Return Type": r.kind, "Return Reason": r.reason,
    }));
    if (rows.length) {
      await importReturnsFromRows({
        channelId: channels[ch].id, fileName: `${ch.toLowerCase()}-returns-demo.csv`, rows, userId: staff.id,
        mapping: { orderId: "Order ID", sku: "SKU", returnId: "Return ID", qty: "Quantity", returnType: "Return Type", reason: "Return Reason" },
      });
    }
  }
  const allReturns = await prisma.return.findMany({ orderBy: { id: "asc" } });
  for (const [i, ret] of allReturns.entries()) {
    if (i % 3 === 0) continue; // leave some waiting for inspection
    await inspectReturn({ returnId: ret.id, condition: i % 4 === 1 ? "DAMAGED" : "GOOD", rackId: racks[9].id, userId: staff.id,
      note: i % 4 === 1 ? "Stain near border, kept aside" : "Folded and repacked" });
  }

  console.log("Customer queries…");
  const someOrders = await prisma.channelOrder.findMany({ include: { lines: { include: { channelSku: true } } }, take: 40, orderBy: { orderedAt: "desc" } });
  const qSpecs: [string, string, "SIZE" | "COLOUR" | "QUALITY" | "DELIVERY" | "RETURN" | "BILLING" | "OTHER", "OPEN" | "WAITING" | "CLOSED", "WHATSAPP" | "PHONE" | "EMAIL" | "MARKETPLACE", string][] = [
    ["Colour looks darker than the photo", "Priya", "COLOUR", "OPEN", "MARKETPLACE", "Buyer says the red is closer to maroon. Asked for a photo in daylight."],
    ["Is the saree length 5.5 m without blouse?", "Anita", "SIZE", "CLOSED", "WHATSAPP", "Confirmed 5.5 m, blouse piece not included."],
    ["Parcel not delivered after 8 days", "Rohit", "DELIVERY", "WAITING", "MARKETPLACE", "Raised with courier, waiting for update."],
    ["Fabric feels thinner than expected", "Meena", "QUALITY", "OPEN", "MARKETPLACE", "Rayon GSM query. Offered return."],
    ["Need GST invoice for order", "Kapoor Collections", "BILLING", "CLOSED", "EMAIL", "Sent invoice copy by email."],
    ["Wants exchange for different colour", "Sana", "RETURN", "WAITING", "WHATSAPP", "Exchange allowed once the return reaches us."],
    ["Dupatta has a pulled thread", "Kavya", "QUALITY", "OPEN", "MARKETPLACE", "Asked for photos; may be transit damage."],
    ["Bulk order of 200 m georgette?", "Sharma Boutique", "OTHER", "OPEN", "PHONE", "Quoted ₹150/m for 200 m. Waiting for confirmation."],
    ["Colour fading after first wash", "Deepa", "QUALITY", "CLOSED", "MARKETPLACE", "Advised cold wash; refund given by platform."],
    ["Can I get 3 m instead of 2.5 m?", "Farah", "SIZE", "CLOSED", "WHATSAPP", "Told her to order 2 pieces; listing is fixed length."],
    ["Return pickup not happened", "Arjun", "RETURN", "OPEN", "MARKETPLACE", "Pickup failed twice; buyer asked to reschedule."],
  ];
  for (const [i, [subject, name, category, status, source, note]] of qSpecs.entries()) {
    const order = source === "MARKETPLACE" ? someOrders[i * 3 % someOrders.length] : undefined;
    const articleId = order?.lines[0]?.channelSku?.articleId ?? (category === "OTHER" ? art("GG-310").id : pick(articles).id);
    const opened = daysAgo(Math.floor(rand() * 20), 10 + i % 8);
    await prisma.query.create({
      data: {
        subject, customerName: name, customerContact: source === "EMAIL" ? "buyer@example.com" : source === "MARKETPLACE" ? "Marketplace buyer message" : `+91 9${Math.floor(100000000 + rand() * 899999999)}`,
        source, category, status, channelId: order?.channelId ?? null, orderId: order?.id ?? null, articleId,
        assignedToId: i % 2 ? staff.id : owner.id, openedAt: opened, closedAt: status === "CLOSED" ? new Date(opened.getTime() + 864e5) : null,
        notes: { create: [{ body: note, userId: i % 2 ? staff.id : owner.id, at: new Date(opened.getTime() + 3600e3) }] },
      },
    });
  }

  // A mill delivery note with roll-wise detail, entered the way the owner would upload it.
  const list = parsePackingList(await readGrid("mill-packing-list.csv", readFileSync(join(__dirname, "..", "samples", "mill-packing-list.csv"))));
  const shirting = await prisma.materialType.create({ data: { name: "Cotton shirting" } });
  const refs = [...new Set(list.docs.flatMap((doc) => doc.rolls.map((r) => r.designRef)))];
  const mill = await commitPackingList({
    fileName: "mill-packing-list.csv",
    supplier: { create: { name: "Sample Weaving Mills Pvt Ltd", gstin: list.docs[0].supplierGstin, state: null } },
    designs: refs.map((ref, i) => ({
      designRef: ref, articleId: null,
      create: { name: ["Oxford shirting", "Oxford shirting (blue)", "Poplin check"][i] ?? ref, materialTypeId: shirting.id, saleRatePerM: [210, 210, 240][i] ?? 200, blend: i === 2 ? "Cotton 60%, Polyester 40%" : "Cotton 100%" },
    })),
    docs: list.docs.map((doc, i) => ({
      invoiceNo: doc.invoiceNo, date: doc.date, orderNo: doc.orderNo, include: true, rolls: doc.rolls,
      // The first bill prices the Oxford's grade 2 roll lower, as mills often do.
      rows: groupByDesign(doc.rolls).flatMap((g) => {
        const rackId = racks[i === 0 ? 5 : 6].id;
        if (i === 0 && g.designRef.startsWith("SW31")) {
          return [{ designRef: g.designRef, grade: "1", ratePerM: 168, rackId }, { designRef: g.designRef, grade: "2", ratePerM: 140, rackId }];
        }
        return [{ designRef: g.designRef, ratePerM: i === 0 ? 148 : 110, rackId }];
      }),
    })),
  }, owner.id);
  const firstRolls = await prisma.roll.findMany({ where: { supplierId: mill.supplierId }, orderBy: { id: "asc" }, take: 2 });
  if (firstRolls[0]) await prisma.roll.update({ where: { id: firstRolls[0].id }, data: { status: "CUT" } });

  console.log("Money in and out…");
  // Sample running costs and marketplace payouts for the last three months (made-up amounts).
  await prisma.cashEntry.create({ data: { direction: "IN", category: "Owner capital", amount: 150000, mode: "Bank", date: daysAgo(89, 10), notes: "Opening bank balance", userId: owner.id } });
  await prisma.cashEntry.create({ data: { direction: "IN", category: "Owner capital", amount: 25000, mode: "Cash", date: daysAgo(89, 10), notes: "Opening cash in the drawer", userId: owner.id } });
  for (const back of [0, 30, 60]) {
    const at = (n: number) => daysAgo(Math.min(89, back + n), 11);
    const monthly = [
      { direction: "OUT", category: "Rent", amount: 9000, mode: "Bank", date: at(2), paidTo: "Shop landlord" },
      { direction: "OUT", category: "Salaries", amount: 8000, mode: "Bank", date: at(1), paidTo: "Counter and godown staff" },
      { direction: "OUT", category: "Electricity", amount: 1200 + back * 10, mode: "UPI", date: at(6), paidTo: "Electricity board" },
      { direction: "OUT", category: "Packing material", amount: 900, mode: "Cash", date: at(9), paidTo: "Poly bags and tape" },
      { direction: "OUT", category: "Transport and freight", amount: 700 + back * 5, mode: "Cash", date: at(12), paidTo: "Local tempo" },
      { direction: "OUT", category: "Marketplace fees", amount: 2600 + back * 10, mode: "Bank", date: at(4), paidTo: "Amazon, Flipkart and Meesho commission" },
      { direction: "IN", category: "Marketplace payout", amount: 12000 - back * 50, mode: "Bank", date: at(4), paidTo: "Marketplace settlements" },
      { direction: "OUT", category: "Owner drawings", amount: 5000, mode: "Bank", date: at(14) },
    ] as const;
    for (const e of monthly) if (back + 1 < 90) await prisma.cashEntry.create({ data: { ...e, userId: owner.id } });
  }
  await prisma.cashEntry.create({ data: { direction: "OUT", category: "Shop upkeep", amount: 2500, mode: "Cash", date: daysAgo(21, 16), paidTo: "Tube lights and fan repair", userId: owner.id } });
  await prisma.cashEntry.create({ data: { direction: "IN", category: "Other income", amount: 1200, mode: "Cash", date: daysAgo(17, 17), notes: "Sold empty cartons", userId: owner.id } });

  const counts = {
    articles: await prisma.article.count(), invoices: await prisma.invoice.count(), orders: await prisma.channelOrder.count(),
    returns: await prisma.return.count(), rolls: await prisma.roll.count(), queries: await prisma.query.count(), movements: await prisma.stockMovement.count(),
  };
  console.log("Seeded", counts);
  console.log("Sign in as owner@demo.in / owner123 or staff@demo.in / staff123");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
