import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTemplate, TEMPLATE_COLUMNS } from "../src/lib/purchases/template";

const H: string[] = TEMPLATE_COLUMNS.map((c) => c.head);

test("reads the new-rolls template, carrying the bill down to every row", () => {
  const row = (o: Record<string, string>) => H.map((h) => o[h] ?? "");
  const grid = [
    ["Fill one row per roll"],
    H,
    row({ "Bill No": "B-101", Merchant: "Example Mills", "Date (DD-MM-YYYY)": "20-12-2026", "Roll No": "1", "Category (A-J)": "C", Meters: "100.5", "Sample cut (Yes/No)": "Yes" }),
    row({ "Roll No": "2", "Category (A-J)": "d", Meters: "98" }),
    row({}),
  ];
  const docs = parseTemplate(grid);
  assert.ok(docs);
  assert.equal(docs!.length, 1);
  assert.equal(docs![0].invoiceNo, "B-101");
  assert.equal(docs![0].rows.length, 2);
  assert.equal(docs![0].rows[0].sample, true);
  assert.equal(docs![0].rows[1].sample, false);
  assert.equal(docs![0].rows[1].category, "D");
});

test("a file that isn't the template is left to the packing-list reader", () => {
  assert.equal(parseTemplate([["Lot", "Pcs"], ["1", "2"]]), null);
});
