/**
 * The whole life of a roll against a real database. Uses DATABASE_URL from .env, so point it at
 * a throwaway database: it wipes the tables first. Run: npm run test:db
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import { getRecentActivity } from "../src/lib/activity";
import * as svc from "../src/lib/services/tracking";
import * as dlv from "../src/lib/services/delivery";

const skip = process.env.RUN_DB_TESTS !== "1";
let uid = 0;

before(async () => {
  if (skip) return;
  if (!/test/.test(process.env.DATABASE_URL ?? "")) throw new Error("Point DATABASE_URL at a database whose name contains 'test'");
  await prisma.$executeRawUnsafe(`TRUNCATE "Event","Label","MillRef","Item","Delivery","Customer","Inward","Merchant","Rack","User","Setting" RESTART IDENTITY CASCADE`);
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
  Array.from({ length: n }, (_, i) => ({ materialNo: "MAT-1", rollNo: `MR${i}`, batchNo: "B1", category: "A", count: 40, millCm: meters * 100 }));

test("a roll's whole life: inward, rack, cut, send, return, kundli", { skip }, async () => {
  const inw = await svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-1", inwardDate: new Date(), kind: "ROLL", rows: rows(2) }, uid);
  assert.equal(inw.codes.length, 2);
  const [a, b] = inw.codes;
  const roll = await prisma.item.findUniqueOrThrow({ where: { code: a }, include: { millRef: true } });
  assert.equal(roll.usableCm, 10000, "nothing is taken off at inward: a sample is cut like any piece");
  assert.equal(roll.rollNo, "1", "the first roll gets roll no. 1");
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: b } })).rollNo, "2");
  assert.equal(roll.millCm, 10000);
  assert.equal(roll.millRef?.rollNo, "MR0");
  assert.ok(!a.includes("MR0") && !a.includes("MAT"), "our code holds nothing of the mill's");

  // The same invoice or mill roll can't come in twice.
  await assert.rejects(svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-1", inwardDate: new Date(), kind: "ROLL", rows: rows(1) }, uid), /already entered/);
  await assert.rejects(svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-2", inwardDate: new Date(), kind: "ROLL", rows: rows(1) }, uid), /already entered as/);

  // Put-away, then a move.
  assert.match((await svc.putAway("K-A01-1", a, uid)).message, /assigned to K-A01-1/);
  assert.match((await svc.putAway("K-A01-1", b, uid)).message, /assigned to/);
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
  await assert.rejects(svc.cut({ parentCode: a, kind: "CUT", cm: 10001 }, uid), /Only 100 m is left/);
  await svc.cut({ parentCode: a, kind: "CUT", cm: 40, destination: "sample" }, uid).then((x) => svc.send({ codes: [x.code], destination: "discard" }, uid));
  const taga = await svc.cut({ parentCode: a, kind: "TAGA", cm: 4000, leftForm: "THAAN" }, uid);
  assert.equal(taga.code, `${a}-02`);
  assert.equal(taga.rollNo, "1-02", "a piece's roll no. follows its roll's");
  assert.equal(taga.leftCm, 5960);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: a } })).kind, "THAAN", "what's left is now a book fold");
  const thaan = await svc.cut({ parentCode: taga.code, kind: "THAAN", cm: 2000, destination: "dispatch" }, uid);
  assert.equal(thaan.code, `${a}-02-01`);
  const p3 = await svc.cut({ parentCode: thaan.code, kind: "CUT", cm: 100 }, uid);
  assert.equal(p3.code, `${a}-02-01-01`);
  await assert.rejects(svc.cut({ parentCode: p3.code, kind: "CUT", cm: 10 }, uid), /can't be split further/);
  const piece = await svc.cut({ parentCode: a, kind: "CUT", cm: 600 }, uid);
  assert.equal(piece.code, `${a}-03`);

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
  const dmg = await svc.returnPiece({ code: thaan.code, reason: "Quality complaint", condition: "damaged", placeTo: "K-OPEN-1" }, uid);
  assert.equal(dmg.condition, "damaged");
  assert.equal(dmg.placed, "K-OPEN-1", "the returned piece goes where the person chose (open area)");
  assert.equal(await prisma.event.count({ where: { type: "MARKED_DAMAGED", item: { code: thaan.code } } }), 1);
  await svc.clearDamaged(thaan.code, "Checked", uid);
  const again = await svc.cut({ parentCode: thaan.code, kind: "CUT", cm: 500 }, uid);
  assert.equal(again.code, `${a}-02-01-02`);

  // Kundli: family tree and meters add up; mill numbers only for the owner.
  const k = await svc.kundli(a, false);
  assert.ok(k);
  assert.equal(k!.millRef, null);
  assert.equal(k!.meterCheck.gapCm, 0);
  assert.deepEqual(k!.tree!.children.map((c) => c.code), [`${a}-01`, `${a}-02`, `${a}-03`]);
  assert.deepEqual(k!.tree!.children[1].children.map((c) => c.code), [`${a}-02-01`]);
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

test("suiting gets an S code and can't go to sample; our roll no. can be typed", { skip }, async () => {
  const inw = await svc.createInward({ merchantName: "Suit Co", invoiceNo: "S-1", inwardDate: new Date(), kind: "SUITING", rows: [{ category: "G", millCm: 2500, ourRollNo: "500" }, { category: "G", millCm: 2500 }] }, uid);
  const [s, s2] = inw.codes;
  assert.match(s, /^S/);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: s } })).rollNo, "500");
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: s2 } })).rollNo, "501", "the next number after the highest");
  await assert.rejects(svc.createInward({ merchantName: "suit co", invoiceNo: "S-2", inwardDate: new Date(), kind: "SUITING", rows: [{ category: "G", millCm: 100, ourRollNo: "500" }] }, uid), /already used/);
  assert.equal(await prisma.merchant.count({ where: { name: { equals: "suit co", mode: "insensitive" } } }), 1, "a typed merchant name finds the same merchant");
  const found = await svc.lookup("500");
  assert.equal(found.type === "item" && found.code, s, "typing our roll no. finds the piece");
  await assert.rejects(svc.send({ codes: [s], destination: "sample", reference: "x" }, uid), /Suiting can't go/);
});

test("Vadgaon: a store with no racks; pieces there can be cut, sent on or brought back", { skip }, async () => {
  const inw = await svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-9", inwardDate: new Date(), kind: "ROLL", rows: [{ category: "B", millCm: 5000 }, { category: "B", millCm: 5000 }] }, uid);
  const [c, d] = inw.codes;
  await svc.send({ codes: [c, d], destination: "vadgaon" }, uid);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: c } })).status, "AT_VADGAON");
  await assert.rejects(svc.send({ codes: [c], destination: "vadgaon" }, uid), /already at Godown 2/);
  const piece = await svc.cut({ parentCode: c, kind: "THAAN", cm: 1000 }, uid);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: piece.code } })).status, "AT_VADGAON", "a piece cut there stays there");
  await svc.send({ codes: [piece.code], destination: "retail" }, uid);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: piece.code } })).status, "SENT");
  const back = await svc.putAway("K-A01-1", d, uid);
  assert.match(back.message, /assigned to K-A01-1/);
  const ev = await prisma.event.findFirstOrThrow({ where: { type: "PUT_AWAY", item: { code: d } }, orderBy: { id: "desc" } });
  assert.equal(ev.note, "Back from Godown 2");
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

test("dispatch: a delivery gathers pieces, a cancelled piece stays in stock, then it goes with a delivery no.", { skip }, async () => {
  const inw = await svc.createInward({ merchantName: "Test Mills", invoiceNo: "INV-20", inwardDate: new Date(), kind: "ROLL", rows: [1, 2, 3].map(() => ({ category: "C", millCm: 3000 })) }, uid);
  const [x, y, z] = inw.codes;
  const d = await dlv.createDelivery({ name: "Shah Fabrics", phone: "98765 43210", dispatchType: "Transport" }, uid);
  assert.match(d.deliveryNo, /^D-\d{4}$/);
  assert.match(d.customerNo!, /^C-\d{4}$/);
  const again = await dlv.createDelivery({ name: "shah fabrics", phone: "9876543210" }, uid);
  assert.equal(again.customerNo, d.customerNo, "the same phone finds the same customer");
  const byCode = await dlv.createDelivery({ customerNo: d.customerNo }, uid);
  assert.equal(byCode.customerNo, d.customerNo, "the customer code alone finds the customer");
  const own = await dlv.createDelivery({ name: "Patel Stores", customerNo: "pat-7" }, uid);
  assert.equal(own.customerNo, "PAT-7", "a new customer can get the code typed for them");
  const noPhone = await dlv.createDelivery({ name: "No Phone Traders" }, uid);
  assert.match(noPhone.customerNo!, /^C-\d{4}$/, "the phone is not needed");
  for (const x of [byCode, own, noPhone]) await dlv.cancelDelivery(x.deliveryNo, uid);
  await dlv.addDeliveryNote(own.deliveryNo, "Delivery cancelled by the customer", uid);
  await dlv.cancelDelivery(again.deliveryNo, uid);
  for (const c of [x, y, z]) await dlv.addToDelivery(d.deliveryNo, c, uid);
  await assert.rejects(dlv.addToDelivery(d.deliveryNo, "zzz", uid), /not a roll or piece/);
  const off = await dlv.removeFromDelivery(d.deliveryNo, z, uid);
  assert.match(off.message, /back in stock/);
  const list = await dlv.packingList(d.deliveryNo);
  assert.deepEqual(list!.items.map((i) => i.code).sort(), [x, y].sort());
  const sent = await dlv.dispatchDelivery(d.deliveryNo, uid);
  await dlv.addDeliveryNote(d.deliveryNo, "Invoice no. B-77", uid);
  const notes = (await dlv.packingList(d.deliveryNo))!.notes;
  assert.equal(notes.at(-1)?.text, "Invoice no. B-77", "a comment is kept after the delivery is made");
  assert.equal(notes.at(-1)?.user.name, "Tester");
  assert.equal(sent.pieces, 2);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: x } })).status, "SENT");
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: z } })).status, "RECEIVED", "the cancelled roll is still in stock");
  await assert.rejects(dlv.addToDelivery(d.deliveryNo, z, uid), /already gone/);
});

test("meters can be corrected after cutting; the difference is kept for the merchant report", { skip }, async () => {
  const inw = await svc.createInward({ merchantName: "Short Mills", invoiceNo: "INV-30", inwardDate: new Date(), kind: "ROLL", rows: [{ category: "D", millCm: 10000 }] }, uid);
  const [c] = inw.codes;
  await svc.cut({ parentCode: c, kind: "CUT", cm: 2000 }, uid);
  await svc.correctMeters(c, 7700, "Re-measured", uid);
  const ev = await prisma.event.findFirstOrThrow({ where: { type: "CORRECTION", item: { code: c } } });
  assert.equal(ev.deltaCm, -300, "3 m short");
  const k = await svc.kundli(c, true);
  assert.equal(k!.meterCheck.gapCm, 0, "meters still add up after the correction");
});

test("manual picker locates torn labels without changing stock or revealing mill numbers to staff", { skip }, async () => {
  const { findManualItems } = await import("../src/lib/manualLookup");
  const inw = await svc.createInward({
    merchantName: "Manual Test Mills", invoiceNo: "MANUAL-01", inwardDate: new Date(), kind: "ROLL",
    rows: [{ category: "D", millCm: 5200, materialNo: "PRIVATE-MAT-TEST", ourRollNo: "9090" }],
  }, uid);
  const code = inw.codes[0];
  await svc.putAway("K-A01-1", code, uid);
  const no = await findManualItems("9090", "takeOut", false);
  assert.ok(no.rows.some((r) => r.code === code && r.rack === "K-A01-1"));
  assert.ok((await findManualItems("k-a01-1", "takeOut", false)).rows.some((r) => r.code === code));
  assert.equal((await findManualItems("PRIVATE-MAT-TEST", "takeOut", false)).rows.length, 0);
  assert.ok((await findManualItems("PRIVATE-MAT-TEST", "takeOut", true)).rows.some((r) => r.code === code));
  assert.equal((await findManualItems(code, "return", true)).rows.length, 0);
  assert.equal((await findManualItems(code, "cut", true)).rows.length, 0, "rack stock must be taken out first");
  const out = await svc.takeOut(code, "K-A01-1", uid);
  assert.equal(out.ok, true);
  const choices = await findManualItems("9090", "cut", false);
  assert.equal(choices.rows.find((r) => r.code === code)?.status, "OUT_OF_RACK");
  const child = await svc.cut({ parentCode: code, kind: "CUT", cm: 1000 }, uid);
  assert.ok((await findManualItems("PRIVATE-MAT-TEST", "send", true)).rows.some((r) => r.code === child.code));
  await svc.send({ codes: [child.code], destination: "retail" }, uid);
  assert.ok((await findManualItems("9090-01", "return", false)).rows.some((r) => r.code === child.code));
  assert.ok(!(await findManualItems("9090-01", "putAway", false)).rows.some((r) => r.code === child.code), "customer dispatch must return before storing");
  await svc.putAway("K-A01-2", code, uid, null, true);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code }, include: { rack: true } })).rack?.code, "K-A01-2");
  // A second operator may have placed the piece again after the first operator picked it.
  await assert.rejects(svc.putAway("K-A01-1", code, uid, null, true), /Use Take out first/);
  await assert.rejects(svc.cut({ parentCode: code, kind: "CUT", cm: 10, requireOut: true }, uid), /Use Take out first/);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code }, include: { rack: true } })).rack?.code, "K-A01-2");
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code } })).leftCm, 4200);
});

test("post-cut dispositions preserve meters and reject stale/duplicate actions", { skip }, async () => {
  const { codes: [parent] } = await svc.createInward({
    merchantName: "Disposition Test Mills", invoiceNo: "CUT-DISPOSITION-1", inwardDate: new Date(), kind: "ROLL",
    rows: [{ category: "D", millCm: 10000 }],
  }, uid);
  await svc.putAway("K-A01-1", parent, uid);
  await svc.takeOut(parent, "K-A01-1", uid);
  const child = await svc.cut({ parentCode: parent, kind: "CUT", cm: 2500, requireOut: true }, uid);
  assert.equal(child.leftCm, 7500);
  const expectChild = { status: "OUT_OF_RACK" as const, leftCm: 2500, destination: null };
  const expectParent = { status: "OUT_OF_RACK" as const, leftCm: 7500, destination: null };
  // Send the cut piece, then assign the leftover: independent, canonical item records.
  await svc.send({ codes: [child.code], destination: "retail", expected: expectChild }, uid);
  await assert.rejects(svc.send({ codes: [child.code], destination: "retail", expected: expectChild }, uid), /changed since the cut/);
  await svc.putAway("K-A01-2", parent, uid, null, true, expectParent);
  await assert.rejects(svc.send({ codes: [parent], destination: "retail", expected: expectParent }, uid), /changed since the cut/);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: child.code } })).status, "SENT");
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: parent }, include: { rack: true } })).rack?.code, "K-A01-2");
  assert.equal(await prisma.event.count({ where: { item: { code: child.code }, type: "SENT" } }), 1);
  assert.equal((await svc.kundli(parent, true))!.meterCheck.gapCm, 0);

  const { codes: [roll] } = await svc.createInward({
    merchantName: "Disposition Test Mills", invoiceNo: "CUT-DISPOSITION-2", inwardDate: new Date(), kind: "ROLL",
    rows: [{ category: "D", millCm: 10000 }],
  }, uid);
  const piece = await svc.cut({ parentCode: roll, kind: "CUT", cm: 1000, requireOut: true }, uid);
  const expected = { status: "OUT_OF_RACK" as const, leftCm: 1000, destination: null };
  const delivery = await dlv.createDelivery({ name: "Cut Test Customer", dispatchType: "Transport" }, uid, piece.code, expected);
  const staged = await prisma.item.findUniqueOrThrow({ where: { code: piece.code }, include: { delivery: true } });
  assert.equal(staged.delivery?.deliveryNo, delivery.deliveryNo, "the preselected piece is added atomically");
  assert.equal(staged.status, "OUT_OF_RACK", "reservation is not dispatch");
  await dlv.addToDelivery(delivery.deliveryNo, piece.code, uid, expected);
  assert.equal(await prisma.event.count({ where: { item: { code: piece.code }, type: "DELIVERY_ADDED" } }), 1, "refresh/retry cannot add a duplicate");
  const deliveries = await prisma.delivery.count();
  await assert.rejects(dlv.createDelivery({ name: "Other" }, uid, piece.code, expected), /changed since the cut/);
  assert.equal(await prisma.delivery.count(), deliveries, "a stale selected piece leaves no orphan delivery");
  await dlv.dispatchDelivery(delivery.deliveryNo, uid);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: piece.code } })).status, "SENT");
  const rootExpected = { status: "RECEIVED" as const, leftCm: 9000, destination: null };
  await svc.send({ codes: [roll], destination: "vadgaon", expected: rootExpected }, uid);
  assert.equal((await prisma.item.findUniqueOrThrow({ where: { code: roll } })).status, "AT_VADGAON");
  assert.equal((await svc.kundli(roll, true))!.meterCheck.gapCm, 0);
});


test("recent activity is bounded, newest first, and scoped to the signed-in role", { skip }, async () => {
  const member = await prisma.user.create({ data: { name: "Activity member", role: "STAFF", pinHash: "x" } });
  const now = new Date(Date.now() + 60_000);
  // More than a page of entries, with matching timestamps to exercise the id tie-break.
  await prisma.event.createMany({ data: Array.from({ length: 21 }, (_, i) => ({
    type: "LABEL_PRINTED" as const, userId: uid, at: now, note: `Activity owner ${i}`,
  })) });
  await prisma.event.create({ data: { type: "LABEL_PRINTED", userId: member.id, at: now, note: "Activity member entry" } });
  const staff = await getRecentActivity({ uid: member.id, name: member.name, role: "STAFF" });
  assert.deepEqual(staff.map((e) => e.note), ["Activity member entry"]);
  for (const role of ["OWNER", "SUPERVISOR"] as const) {
    const all = await getRecentActivity({ uid, name: "Tester", role });
    assert.equal(all.length, 20);
    assert.equal(all[0].note, "Activity member entry");
    assert.equal(all[1].note, "Activity owner 20");
    assert.ok(all.every(e => e.at.getTime() === now.getTime()));
  }
});
