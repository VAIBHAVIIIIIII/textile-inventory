/**
 * The whole life of a roll against a real database. Uses DATABASE_URL from .env, so point it at
 * a throwaway database: it wipes the tables first. Run: npm run test:db
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import * as svc from "../src/lib/services/tracking";

const skip = process.env.RUN_DB_TESTS !== "1";
let uid = 0;

before(async () => {
  if (skip) return;
  if (!/test/.test(process.env.DATABASE_URL ?? "")) throw new Error("Point DATABASE_URL at a database whose name contains 'test'");
  await prisma.$executeRawUnsafe(`TRUNCATE "Event","Label","MillRef","Item","Inward","Merchant","Rack","User","Setting" RESTART IDENTITY CASCADE`);
  uid = (await prisma.user.create({ data: { name: "Tester", role: "OWNER", pinHash: "x" } })).id;
  for (const code of ["K-A01-1", "K-A01-2"]) {
    const [, row, shelf] = code.split("-");
    await prisma.rack.create({ data: { code, row, shelf: Number(shelf) } });
  }
  await prisma.rack.create({ data: { code: "K-OPEN-1", row: "OPEN", shelf: 1, name: "Open area" } });
});
after(async () => {
  await prisma.$disconnect();
});

const rows = (n: number, meters = 100) =>
  Array.from({ length: n }, (_, i) => ({ materialNo: "MAT-1", rollNo: `MR${i}`, batchNo: "B1", category: "A", count: 40, millCm: meters * 100, sample: i === 0 }));

test("a roll's whole life: inward, rack, cut, send, return, kundli", { skip }, async () => {
  const inw = await svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-1", inwardDate: new Date(), kind: "ROLL", rows: rows(2) }, uid);
  assert.equal(inw.codes.length, 2);
  const [a, b] = inw.codes;
  const roll = await prisma.item.findUniqueOrThrow({ where: { code: a }, include: { millRef: true } });
  assert.equal(roll.usableCm, 9960, "0.4 m sample cut, because it was ticked");
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: b } })).usableCm, 10000, "no sample ticked, nothing cut");
  assert.equal(roll.millCm, 10000);
  assert.equal(roll.millRef?.rollNo, "MR0");
  assert.ok(!a.includes("MR0") && !a.includes("MAT"), "our code holds nothing of the mill's");

  // The same invoice or mill roll can't come in twice.
  await assert.rejects(svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-1", inwardDate: new Date(), kind: "ROLL", rows: rows(1) }, uid), /already entered/);
  await assert.rejects(svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-2", inwardDate: new Date(), kind: "ROLL", rows: rows(1) }, uid), /already entered as/);

  // Put-away, then a move.
  assert.match((await svc.putAway("K-A01-1", a, uid)).message, /placed in K-A01-1/);
  assert.match((await svc.putAway("K-A01-1", b, uid)).message, /placed/);
  const mv = await svc.putAway("k-a01-2", b, uid);
  assert.equal(mv.moved, "K-A01-1");

  // Take-out: wrong rack is caught and logged, the right one works.
  const wrong = await svc.takeOut(a, "K-A01-2", uid);
  assert.equal(wrong.ok, false);
  assert.equal(await prisma.event.count({ where: { type: "RACK_MISMATCH" } }), 1);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: a } })).status, "IN_RACK", "still in its rack after a mismatch");
  const right = await svc.takeOut(a, "K-A01-1", uid);
  assert.equal(right.ok, true);

  // Cutting: too much is refused; a thaan straight from the roll; four levels at most.
  await assert.rejects(svc.cut({ parentCode: a, kind: "CUT", cm: 9961 }, uid), /Only 99.6 m is left/);
  const taga = await svc.cut({ parentCode: a, kind: "TAGA", cm: 4000 }, uid);
  assert.equal(taga.code, `${a}-01`);
  assert.equal(taga.leftCm, 5960);
  const thaan = await svc.cut({ parentCode: taga.code, kind: "THAAN", cm: 2000, destination: "dispatch" }, uid);
  assert.equal(thaan.code, `${a}-01-01`);
  const p3 = await svc.cut({ parentCode: thaan.code, kind: "CUT", cm: 100 }, uid);
  assert.equal(p3.code, `${a}-01-01-01`);
  await assert.rejects(svc.cut({ parentCode: p3.code, kind: "CUT", cm: 10 }, uid), /can't be split further/);
  const piece = await svc.cut({ parentCode: a, kind: "CUT", cm: 600 }, uid);
  assert.equal(piece.code, `${a}-02`);

  // Sending needs a reference where the settings say so, and a site for online.
  await assert.rejects(svc.send({ codes: [thaan.code], destination: "dispatch", platform: "Transport" }, uid), /Fill in: Customer and bill no/);
  await assert.rejects(svc.send({ codes: [thaan.code], destination: "dispatch", reference: "Shop A, bill 9" }, uid), /dispatch type/);
  await assert.rejects(svc.send({ codes: [piece.code], destination: "online", reference: "X1" }, uid), /Meesho/);
  await svc.send({ codes: [thaan.code], destination: "dispatch", platform: "Transport", reference: "Shop A, bill 9" }, uid);
  const sentThaan = await prisma.item.findUniqueOrThrow({ where: { code: thaan.code } });
  assert.equal(sentThaan.platform, "Transport", "the dispatch type is kept");
  await svc.send({ codes: [piece.code], destination: "online", platform: "Meesho", reference: "M-1" }, uid);
  await assert.rejects(svc.send({ codes: [piece.code], destination: "retail" }, uid), /already sent/);

  // Returns: short and damaged.
  const ret = await svc.returnPiece({ code: piece.code, reason: "Customer returned", condition: "short", returnedCm: 550 }, uid);
  assert.equal(ret.lossCm, 50);
  await svc.putAway("K-A01-2", piece.code, uid);
  const dmg = await svc.returnPiece({ code: thaan.code, reason: "Quality complaint", condition: "damaged" }, uid);
  assert.equal(dmg.condition, "damaged");
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: thaan.code } })).status, "RETURNED", "a damaged piece is noted, not locked");
  assert.equal(await prisma.event.count({ where: { type: "MARKED_DAMAGED", item: { code: thaan.code } } }), 1);
  // It waits in a spot, then is cut again under its own code (different from the roll's).
  assert.match((await svc.putAway("K-OPEN-1", thaan.code, uid)).message, /placed in K-OPEN-1/);
  const again = await svc.cut({ parentCode: thaan.code, kind: "CUT", cm: 500 }, uid);
  assert.equal(again.code, `${a}-01-01-02`);

  // Kundli: family tree and meters add up; mill numbers only for the owner.
  const k = await svc.kundli(a, false);
  assert.ok(k);
  assert.equal(k!.millRef, null);
  assert.equal(k!.meterCheck.gapCm, 0);
  assert.deepEqual(k!.tree!.children.map((c) => c.code), [`${a}-01`, `${a}-02`]);
  assert.deepEqual(k!.tree!.children[0].children.map((c) => c.code), [`${a}-01-01`]);
  const kp = await svc.kundli(piece.code, true);
  assert.equal(kp!.meterCheck.gapCm, 0, "a short return is counted as loss, so meters still add up");
  assert.equal((kp!.millRef as { rollNo: string }).rollNo, "MR0", "a piece shows its roll's mill numbers to the owner");

  // Cutting the last meters finishes the roll and takes it off its rack.
  const left = (await prisma.item.findUniqueOrThrow({ where: { code: a } })).leftCm;
  const last = await svc.cut({ parentCode: a, kind: "CUT", cm: left }, uid);
  assert.equal(last.finished, true);
  const done = await prisma.item.findUniqueOrThrow({ where: { code: a } });
  assert.equal(done.status, "FINISHED");
  await assert.rejects(svc.putAway("K-A01-1", a, uid), /used up/);
});

test("suiting gets an S code, loses the sample cut only when ticked, and can't go to sample", { skip }, async () => {
  const inw = await svc.createInward({ merchantName: "Suit Co", invoiceNo: "S-1", inwardDate: new Date(), kind: "SUITING", rows: [{ category: "G", millCm: 2500, sample: true }] }, uid);
  const [s] = inw.codes;
  assert.match(s, /^S/);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: s } })).usableCm, 2460);
  await assert.rejects(svc.send({ codes: [s], destination: "sample", reference: "x" }, uid), /Suiting can't go/);
});

test("Vadgaon: a store with no racks; pieces there can be cut, sent on or brought back", { skip }, async () => {
  const inw = await svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-9", inwardDate: new Date(), kind: "ROLL", rows: [{ category: "B", millCm: 5000 }, { category: "B", millCm: 5000 }] }, uid);
  const [c, d] = inw.codes;
  await svc.send({ codes: [c, d], destination: "vadgaon" }, uid);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: c } })).status, "AT_VADGAON");
  await assert.rejects(svc.send({ codes: [c], destination: "vadgaon" }, uid), /already at Warehouse 1/);
  const piece = await svc.cut({ parentCode: c, kind: "THAAN", cm: 1000 }, uid);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: piece.code } })).status, "AT_VADGAON", "a piece cut there stays there");
  await svc.send({ codes: [piece.code], destination: "retail" }, uid);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: piece.code } })).status, "SENT");
  const back = await svc.putAway("K-A01-1", d, uid);
  assert.match(back.message, /placed in K-A01-1/);
  const ev = await prisma.event.findFirstOrThrow({ where: { type: "PUT_AWAY", item: { code: d } }, orderBy: { id: "desc" } });
  assert.equal(ev.note, "Back from Warehouse 1 (Vadgaon)");
});

test("labels: the second print of a code is a reprint", { skip }, async () => {
  const inw = await svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-10", inwardDate: new Date(), kind: "ROLL", rows: [{ category: "B", millCm: 5000 }] }, uid);
  await svc.logLabels(inw.codes, uid);
  await svc.logLabels(inw.codes, uid);
  const item = await prisma.item.findUniqueOrThrow({ where: { code: inw.codes[0] } });
  assert.equal(await prisma.event.count({ where: { itemId: item.id, type: "LABEL_PRINTED" } }), 1);
  assert.equal(await prisma.event.count({ where: { itemId: item.id, type: "LABEL_REPRINTED" } }), 1);
});

test("a typo in a scanned code is caught before anything is saved", { skip }, async () => {
  await assert.rejects(svc.putAway("K-A01-1", "R00000Z", uid), /typing mistake/);
  await assert.rejects(svc.putAway("R00000Z", "K-A01-1", uid), /not a location code/);
});
