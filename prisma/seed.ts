/**
 * Demo data, made through the same services the app uses, so every roll has a real history.
 * Everything here is made up. Run on an empty database: npm run db:seed
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import * as svc from "../src/lib/services/tracking";
import * as dlv from "../src/lib/services/delivery";
import { rackCode } from "../src/lib/codes";

const prisma = new PrismaClient();

const IST = 330 * 60000;
/** An instant on an IST day relative to today. */
function at(dayOffset: number, hh: number, mm: number) {
  const today = new Date(Date.now() + IST).toISOString().slice(0, 10);
  const base = new Date(`${today}T00:00:00+05:30`).getTime();
  return new Date(base + dayOffset * 86400000 + (hh * 60 + mm) * 60000);
}

// Everything done since the last stamp is moved to that time (a minute apart), so the demo has days of history.
let lastEvent = 0;
let lastItem = 0;
async function stamp(dayOffset: number, hh: number, mm: number) {
  // Today's entries never land in the future, whatever time the seed runs.
  const t0 = new Date(Math.min(at(dayOffset, hh, mm).getTime(), Date.now() - (dayOffset === 0 ? (20 - hh / 2) * 60000 : 0)));
  const events = await prisma.event.findMany({ where: { id: { gt: lastEvent } }, orderBy: { id: "asc" }, select: { id: true } });
  for (const [i, e] of events.entries()) await prisma.event.update({ where: { id: e.id }, data: { at: new Date(t0.getTime() + i * 45000) } });
  await prisma.item.updateMany({ where: { id: { gt: lastItem } }, data: { createdAt: t0 } });
  await prisma.item.updateMany({ where: { sentAt: { gt: new Date(Date.now() - 60000) } }, data: { sentAt: t0 } });
  await prisma.label.updateMany({ where: { printedAt: { gt: new Date(Date.now() - 600000) } }, data: { printedAt: t0 } });
  await prisma.delivery.updateMany({ where: { createdAt: { gt: new Date(Date.now() - 60000) } }, data: { createdAt: t0 } });
  await prisma.delivery.updateMany({ where: { dispatchedAt: { gt: new Date(Date.now() - 60000) } }, data: { dispatchedAt: t0 } });
  await prisma.deliveryNote.updateMany({ where: { at: { gt: new Date(Date.now() - 60000) } }, data: { at: t0 } });
  lastEvent = events.at(-1)?.id ?? lastEvent;
  lastItem = (await prisma.item.findFirst({ orderBy: { id: "desc" }, select: { id: true } }))?.id ?? lastItem;
}

const pick = <T,>(a: T[], i: number) => a[i % a.length];

async function main() {
  if (await prisma.user.count()) {
    console.log("The database already has data. Run `npm run db:reset` first for a fresh demo.");
    return;
  }

  const pin = (p: string) => bcrypt.hash(p, 10);
  const owner = await prisma.user.create({ data: { name: "Rajesh Patil", phone: "98220 00001", role: "OWNER", pinHash: await pin("1111") } });
  const sup = await prisma.user.create({ data: { name: "Sunita Jadhav", phone: "98220 00002", role: "SUPERVISOR", pinHash: await pin("2222") } });
  const ganesh = await prisma.user.create({ data: { name: "Ganesh More", role: "STAFF", pinHash: await pin("3333") } });
  const imran = await prisma.user.create({ data: { name: "Imran Shaikh", role: "STAFF", pinHash: await pin("3333") } });

  const m1 = await prisma.merchant.create({ data: { name: "Sahyadri Weaving Mills Pvt. Ltd.", gstin: "27AAACS1234M1Z2", city: "Ichalkaranji", phone: "0230 240 0001" } });
  const m2 = await prisma.merchant.create({ data: { name: "Shree Krishna Fabrics", gstin: "24AAAFS5678K1Z5", city: "Surat" } });
  const m3 = await prisma.merchant.create({ data: { name: "Indrayani Suitings", city: "Bhiwandi" } });

  // Her shop (Dec 26): 39 racks, K-01 to K-39, and three open areas. Both can be changed on Manage.
  for (let n = 1; n <= 39; n++) {
    const row = String(n).padStart(2, "0");
    await prisma.rack.create({ data: { code: `K-${row}`, row, shelf: 0 } });
  }
  for (const [row, name] of [["OPEN", "Open area"], ["OPENB", "Open area 2"], ["TABLE", "Under the cutting table"]] as const) {
    await prisma.rack.create({ data: { code: rackCode(row, 1), row, shelf: 1, name } });
  }
  await stamp(-12, 9, 0);

  // ---- Day -10: first delivery from Sahyadri, 12 shirting rolls
  const meters1 = [100, 98.5, 102, 99, 100.4, 97, 101.2, 100, 96.8, 103, 99.6, 100];
  const d1 = await svc.createInward({
    merchantId: m1.id, invoiceNo: "SWM/26-27/0412", inwardDate: at(-10, 10, 0), kind: "ROLL",
    rows: meters1.map((mt, i) => ({
      materialNo: i < 6 ? "SW-2201" : "SW-3105", rollNo: `R${4100 + i}`, batchNo: i < 6 ? "LT-0101" : "LT-0102",
      category: i < 6 ? "A" : "C", count: i < 6 ? 40 : 60, construction: i < 6 ? "132 x 72" : "144 x 80",
      finish: i < 6 ? "Mercerised" : "Peach", remark: i === 4 ? "Small stain at end" : null, millCm: Math.round(mt * 100),
    })),
  }, ganesh.id);
  await svc.logLabels(d1.codes, ganesh.id);
  await stamp(-10, 10, 20);
  const racksA = ["K-01", "K-01", "K-02", "K-02", "K-03", "K-03", "K-04", "K-04", "K-05", "K-05", "K-06", "K-06"];
  for (const [i, c] of d1.codes.entries()) await svc.putAway(racksA[i], c, i % 2 ? imran.id : ganesh.id);
  await stamp(-10, 11, 5);

  // ---- Day -9: two samples go out (one will be overdue)
  await svc.takeOut(d1.codes[0], "K-01", ganesh.id);
  const s1 = await svc.cut({ parentCode: d1.codes[0], kind: "CUT", cm: 150, destination: "sample" }, ganesh.id);
  const s2 = await svc.cut({ parentCode: d1.codes[0], kind: "CUT", cm: 100, destination: "sample" }, ganesh.id);
  await svc.logLabels([s1.code, s2.code], ganesh.id);
  await svc.putAway("K-01", d1.codes[0], ganesh.id);
  await svc.send({ codes: [s1.code], destination: "sample", reference: "Mehta Garments, Pune" }, sup.id);
  await svc.send({ codes: [s2.code], destination: "sample", reference: "Om Tailors, Kolhapur" }, sup.id);
  await stamp(-9, 15, 30);

  // ---- Day -7: delivery from Shree Krishna, 8 rolls
  const d2 = await svc.createInward({
    merchantId: m2.id, invoiceNo: "SKF-1187", inwardDate: at(-7, 11, 0), kind: "ROLL",
    rows: [120, 118.4, 121, 119.5, 80, 82.3, 79, 81].map((mt, i) => ({
      materialNo: i < 4 ? "KR-77" : "KR-81", rollNo: `${9900 + i}`, batchNo: i < 4 ? "B-23" : "B-24",
      category: i < 4 ? "B" : "E", count: i < 4 ? 30 : 50, construction: i < 4 ? "108 x 60" : "120 x 70",
      finish: i < 4 ? "Soft" : "Stiff", millCm: Math.round(mt * 100),
    })),
  }, imran.id);
  await svc.logLabels(d2.codes, imran.id);
  await stamp(-7, 11, 20);
  for (const [i, c] of d2.codes.entries()) await svc.putAway(pick(["K-12", "K-13", "K-14", "K-15"], Math.floor(i / 2)), c, imran.id);
  await stamp(-7, 12, 10);

  // ---- Day -5: folding and dispatch: roll -> tagas -> thaans, and a cut piece for a customer
  await svc.takeOut(d1.codes[1], "K-01", ganesh.id);
  const t1 = await svc.cut({ parentCode: d1.codes[1], kind: "TAGA", cm: 4000 }, ganesh.id);
  const t2 = await svc.cut({ parentCode: d1.codes[1], kind: "TAGA", cm: 4000 }, ganesh.id);
  const th1 = await svc.cut({ parentCode: t1.code, kind: "THAAN", cm: 2000, destination: "dispatch" }, ganesh.id);
  const th2 = await svc.cut({ parentCode: t1.code, kind: "THAAN", cm: 2000, destination: "dispatch" }, ganesh.id);
  await svc.logLabels([t1.code, t2.code, th1.code, th2.code], ganesh.id);
  await svc.putAway("K-07", t2.code, ganesh.id);
  await svc.putAway("K-01", d1.codes[1], ganesh.id);
  const dv1 = await dlv.createDelivery({ name: "Balaji Cloth Stores", phone: "90000 11111", dispatchType: "Transport" }, sup.id);
  for (const c of [th1.code, th2.code]) await dlv.addToDelivery(dv1.deliveryNo, c, sup.id);
  await dlv.dispatchDelivery(dv1.deliveryNo, sup.id);
  await dlv.addDeliveryNote(dv1.deliveryNo, "Invoice no. 2231", sup.id);
  await stamp(-5, 10, 15);

  await svc.takeOut(d2.codes[0], "K-12", imran.id);
  const c1 = await svc.cut({ parentCode: d2.codes[0], kind: "CUT", cm: 1250, destination: "dispatch" }, imran.id);
  await svc.logLabels([c1.code], imran.id);
  const dv2 = await dlv.createDelivery({ name: "Sai Fashion", phone: "90000 22222", dispatchType: "Courier" }, imran.id);
  await dlv.addToDelivery(dv2.deliveryNo, c1.code, imran.id);
  await dlv.dispatchDelivery(dv2.deliveryNo, imran.id);
  await dlv.addDeliveryNote(dv2.deliveryNo, "Cash, no invoice. Challan 118", imran.id);
  await svc.putAway("K-12", d2.codes[0], imran.id);
  await stamp(-5, 14, 40);

  // ---- Day -3: suiting arrives already in book fold (S codes, no trim)
  const d3 = await svc.createInward({
    merchantId: m3.id, invoiceNo: "IS/884", inwardDate: at(-3, 10, 30), kind: "SUITING",
    rows: [25, 25, 24.5, 25, 26, 25].map((mt, i) => ({
      materialNo: "IND-SUIT-12", rollNo: `BF${300 + i}`, batchNo: "S-09", category: i < 3 ? "G" : "H", count: 2,
      construction: "Twill", finish: i < 3 ? "Navy" : "Charcoal", millCm: Math.round(mt * 100),
    })),
  }, ganesh.id);
  await svc.logLabels(d3.codes, ganesh.id);
  await stamp(-3, 10, 45);
  for (const [i, c] of d3.codes.entries()) await svc.putAway(i < 3 ? "K-10" : "K-11", c, ganesh.id);
  await svc.send({ codes: [d3.codes[0]], destination: "online", platform: "Meesho", reference: "MSH-88213450" }, imran.id);
  await svc.send({ codes: [d3.codes[3]], destination: "online", platform: "Amazon", reference: "408-1123344-5566778" }, imran.id);
  await stamp(-3, 16, 0);

  // Rolls for the second godown
  for (const c of [d2.codes[6], d2.codes[7]]) {
    await svc.takeOut(c, "K-15", imran.id);
  }
  await svc.send({ codes: [d2.codes[6], d2.codes[7]], destination: "vadgaon", reference: "Tempo MH12 AB 4521" }, imran.id);
  await stamp(-3, 17, 10);
  await stamp(-2, 9, 30);

  // ---- Day -1: returns, a wrong rack scan and a reprinted label
  await svc.returnPiece({ code: c1.code, reason: "Quality complaint", condition: "short", returnedCm: 1180, note: "Customer says piece was short" }, sup.id);
  await svc.putAway("K-08", c1.code, sup.id);
  await svc.returnPiece({ code: s2.code, reason: "Sample came back", condition: "good" }, ganesh.id);
  await svc.putAway("K-08", s2.code, ganesh.id);
  // A damaged piece comes back, waits in the open area, and can be sold or cut again under its own code.
  await svc.returnPiece({ code: th2.code, reason: "Quality complaint", condition: "damaged", note: "Stain near one edge" }, sup.id);
  await svc.putAway("K-OPEN-1", th2.code, sup.id);
  await stamp(-1, 11, 0);
  await svc.takeOut(d1.codes[6], "K-05", ganesh.id); // listed in K-04
  await svc.takeOut(d1.codes[6], "K-05", ganesh.id, "found_here");
  await svc.putAway("K-04", d1.codes[6], ganesh.id);
  await svc.logLabels([d1.codes[6]], sup.id); // label was torn, reprinted
  await stamp(-1, 15, 20);

  // ---- Today: a new delivery, cuts and a dispatch, one wrong rack
  const d4 = await svc.createInward({
    merchantId: m1.id, invoiceNo: "SWM/26-27/0451", inwardDate: at(0, 9, 30), kind: "ROLL",
    rows: [100, 101.5, 99, 98.2, 100.8].map((mt, i) => ({
      materialNo: "SW-4410", rollNo: `R${4300 + i}`, batchNo: "LT-0140", category: "D", count: 80, construction: "160 x 90",
      finish: "Wrinkle free", millCm: Math.round(mt * 100),
    })),
  }, ganesh.id);
  await svc.logLabels(d4.codes, ganesh.id);
  await stamp(0, 9, 40);
  for (const c of d4.codes.slice(0, 3)) await svc.putAway("K-09", c, ganesh.id);
  await stamp(0, 10, 0);

  await svc.takeOut(d1.codes[8], "K-05", imran.id);
  const c2 = await svc.cut({ parentCode: d1.codes[8], kind: "CUT", cm: 640, destination: "online" }, imran.id);
  const c3 = await svc.cut({ parentCode: d1.codes[8], kind: "CUT", cm: 520, destination: "retail" }, imran.id);
  await svc.logLabels([c2.code, c3.code], imran.id);
  await svc.send({ codes: [c2.code], destination: "online", platform: "Flipkart", reference: "OD3312987766" }, imran.id);
  await svc.send({ codes: [c3.code], destination: "retail", reference: "Counter bill 118" }, imran.id);
  await svc.putAway("K-05", d1.codes[8], imran.id);
  await stamp(0, 12, 30);

  await svc.takeOut(d2.codes[4], "K-12", ganesh.id); // listed in K-14
  await svc.takeOut(d2.codes[4], "K-12", ganesh.id, "look_again");
  await svc.takeOut(d2.codes[4], "K-14", ganesh.id);
  const t3 = await svc.cut({ parentCode: d2.codes[4], kind: "TAGA", cm: 3900, leftForm: "THAAN" }, ganesh.id);
  await svc.logLabels([t3.code], ganesh.id);
  // Re-measured rolls: the merchant meter check shows who writes wrong meters.
  await svc.correctMeters(d2.codes[1], (await prisma.item.findUniqueOrThrow({ where: { code: d2.codes[1] } })).leftCm - 180, "Re-measured, 1.8 m short", sup.id);
  await svc.correctMeters(d2.codes[2], (await prisma.item.findUniqueOrThrow({ where: { code: d2.codes[2] } })).leftCm - 120, "Re-measured, 1.2 m short", sup.id);
  await svc.correctMeters(d1.codes[3], (await prisma.item.findUniqueOrThrow({ where: { code: d1.codes[3] } })).leftCm + 50, "Re-measured, 0.5 m more", sup.id);
  // A delivery being got ready for tomorrow, with one roll taken off at the last minute.
  await svc.putAway("K-OPEN-1", d4.codes[3], ganesh.id);
  await svc.putAway("K-OPEN-1", d4.codes[4], ganesh.id);
  const dv3 = await dlv.createDelivery({ name: "Mehta Garments", phone: "90000 33333", dispatchType: "Transport" }, sup.id);
  for (const c of [d4.codes[3], d4.codes[4], d3.codes[1]]) await dlv.addToDelivery(dv3.deliveryNo, c, sup.id);
  await dlv.removeFromDelivery(dv3.deliveryNo, d3.codes[1], sup.id);
  await stamp(0, 16, 10);

  console.log(`Seeded: ${await prisma.item.count()} items, ${await prisma.event.count()} events, ${await prisma.rack.count()} racks.`);
  console.log("Logins: Rajesh Patil (owner) PIN 1111 · Sunita Jadhav (supervisor) 2222 · Ganesh More and Imran Shaikh (staff) 3333");
  void owner;
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
