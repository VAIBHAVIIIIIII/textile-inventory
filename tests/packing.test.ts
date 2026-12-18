import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import * as XLSX from "xlsx";
import { readGrid } from "../src/lib/purchases/grid";
import { parsePackingList, groupByDesign } from "../src/lib/purchases/packingList";
import { stateFromGstin } from "../src/lib/gst";

const sample = readFileSync(path.join(__dirname, "..", "samples", "mill-packing-list.csv"));

test("reads every bill, roll and total from a mill packing list", async () => {
  const list = parsePackingList(await readGrid("mill-packing-list.csv", sample));
  assert.equal(list.docs.length, 2);
  const [a, b] = list.docs;
  assert.equal(a.supplierName, "SAMPLE WEAVING MILLS PVT. LTD.");
  assert.equal(a.supplierGstin, "24AAACS1234M1Z2");
  assert.equal(a.invoiceNo, "SWM26-27-0411");
  assert.equal(a.date, "2026-12-10");
  assert.equal(a.orderNo, "88120");
  assert.equal(a.rolls.length, 6);
  assert.equal(a.totalMeters, 442);
  assert.equal(a.statedMeters, 442);
  assert.deepEqual(a.warnings, []);
  assert.deepEqual(a.rolls[0], {
    designRef: "SW2201-01", lotNo: "LT26/0101", rollNo: "SWR100101", meters: 62, grade: "1", netWtKg: 13.1, grossWtKg: 14.07, pieces: null,
  });
  assert.equal(b.rolls.length, 4);
  assert.equal(b.totalMeters, 100);
  assert.equal(b.rolls.find((r) => r.rollNo === "SWR100204")?.pieces, "15+12");
  const groups = groupByDesign(a.rolls);
  assert.deepEqual(groups.map((g) => [g.designRef, g.rolls.length, g.meters]), [["SW2201-01", 2, 120], ["SW2201-02", 1, 75], ["SW3105-01", 3, 247]]);
});

test("reads the same list saved as an old .xls workbook", async () => {
  const grid = (await readGrid("x.csv", sample));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(grid), "RPTPackingList");
  const xls = XLSX.write(wb, { type: "buffer", bookType: "biff8" }) as Buffer;
  const list = parsePackingList(await readGrid("list.xls", xls));
  assert.equal(list.docs.length, 2);
  assert.equal(list.docs[0].rolls.length, 6);
  assert.equal(list.docs[1].totalMeters, 100);
});

test("flags a total that doesn't match its rolls, and duplicate rolls", () => {
  const grid = [
    ["ACME MILLS"], ["GSTIN : 27AAACA1111A1Z1"],
    ["Challan No", "C-77"], ["Date", "05/12/2026"],
    ["Design No", "Lot", "Than No", "Mtrs", "Grade"],
    ["D-1", "L1", "T1", "50", "A"],
    ["D-1", "L1", "T1", "40", "A"],
    ["", "", "", "TOTAL", "95"],
  ];
  const list = parsePackingList(grid);
  assert.equal(list.docs.length, 1);
  const doc = list.docs[0];
  assert.equal(doc.invoiceNo, "C-77");
  assert.equal(doc.date, "2026-12-05");
  assert.equal(doc.supplierName, "ACME MILLS");
  assert.equal(doc.supplierGstin, "27AAACA1111A1Z1");
  assert.equal(doc.totalMeters, 90);
  assert.ok(doc.warnings.some((w) => w.includes("95")));
  assert.ok(doc.warnings.some((w) => w.includes("T1 is listed twice")));
});

test("says so when a file has no bill or roll table", () => {
  const list = parsePackingList([["Some report"], ["a", "b", "c"]]);
  assert.equal(list.docs.length, 0);
  assert.equal(list.warnings.length, 1);
});

test("gets the state from a GSTIN", () => {
  assert.equal(stateFromGstin("24AAACS1234M1Z2"), "Gujarat");
  assert.equal(stateFromGstin("27ABCDE1234F1Z5"), "Maharashtra");
  assert.equal(stateFromGstin("bad"), null);
});
