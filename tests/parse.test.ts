// Unit tests for report parsing, column detection and money formatting. No database needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseReport, parseDate, normalizeStatus, isCourierReturn, parseQty } from "../src/lib/channels/parse";
import { suggestMapping, missingRequired } from "../src/lib/channels/columns";
import { rowsToOrders } from "../src/lib/channels/importer";
import { amountInWords } from "../src/lib/format";
import { financialYear } from "../src/lib/services/invoices";

const sample = (f: string) => readFileSync(join(__dirname, "..", "samples", f));

test("dates in marketplace formats are read as IST", () => {
  assert.equal(parseDate("2026-12-14T09:12:44+00:00")?.toISOString(), "2026-12-14T09:12:44.000Z");
  assert.equal(parseDate("2026-12-11")?.toISOString(), "2026-12-10T18:30:00.000Z");
  assert.equal(parseDate("16/12/2026")?.toISOString(), "2026-12-15T18:30:00.000Z");
  assert.equal(parseDate("Dec 13, 2026")?.toISOString(), "2026-12-12T18:30:00.000Z");
  assert.equal(parseDate("12-Dec-2026")?.toISOString(), "2026-12-11T18:30:00.000Z");
  assert.equal(parseDate(""), null);
});

test("platform statuses map to the app's order statuses", () => {
  assert.equal(normalizeStatus("Shipped"), "SHIPPED");
  assert.equal(normalizeStatus("Unshipped"), "PENDING");
  assert.equal(normalizeStatus("READY_TO_SHIP"), "PENDING");
  assert.equal(normalizeStatus("APPROVED"), "PENDING");
  assert.equal(normalizeStatus("DELIVERED"), "DELIVERED");
  assert.equal(normalizeStatus("RTO_COMPLETE"), "RETURNED");
  assert.equal(normalizeStatus("RETURN_REQUESTED"), "RETURNED");
  assert.equal(normalizeStatus("Cancelled"), "CANCELLED");
  assert.equal(isCourierReturn("courier_return"), true);
  assert.equal(isCourierReturn("Customer Return"), false);
  assert.equal(parseQty("2"), 2);
  assert.equal(parseQty(""), 1);
});

for (const [file, kind, expectRows] of [
  ["amazon-orders.txt", "ORDERS", 6], ["flipkart-orders.csv", "ORDERS", 5], ["meesho-orders.csv", "ORDERS", 6],
  ["amazon-returns.csv", "RETURNS", 1], ["flipkart-returns.csv", "RETURNS", 2], ["meesho-returns.csv", "RETURNS", 2],
] as const) {
  test(`${file}: columns are detected without help`, async () => {
    const parsed = await parseReport(file, sample(file));
    assert.equal(parsed.rows.length, expectRows);
    const mapping = suggestMapping(parsed.headers, kind);
    assert.deepEqual(missingRequired(mapping, kind), []);
  });
}

test("order lines with the same order ID are grouped into one order", async () => {
  const parsed = await parseReport("flipkart-orders.csv", sample("flipkart-orders.csv"));
  const orders = rowsToOrders(parsed.rows, suggestMapping(parsed.headers, "ORDERS"));
  assert.equal(orders.orders.length, 4);
  const two = orders.orders.find((o) => o.platformOrderId === "OD433119005123660200");
  assert.equal(two?.lines.length, 2);
  assert.equal(two?.status, "PENDING");
});

test("amounts in words and financial year", () => {
  assert.equal(amountInWords(22444), "Rupees Twenty Two Thousand Four Hundred Forty Four Only");
  assert.equal(amountInWords(150000.5), "Rupees One Lakh Fifty Thousand and Fifty Paise Only");
  assert.equal(financialYear(new Date("2026-03-31T10:00:00+05:30")), "2025-26");
  assert.equal(financialYear(new Date("2026-04-01T00:10:00+05:30")), "2026-27");
});
