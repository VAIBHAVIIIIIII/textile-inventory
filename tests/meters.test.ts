import { test } from "node:test";
import assert from "node:assert/strict";
import { m, mtr, toCm } from "../src/lib/meters";

test("meters are read into whole centimetres", () => {
  assert.equal(toCm("99.6"), 9960);
  assert.equal(toCm("100"), 10000);
  assert.equal(toCm("12,5"), 1250);
  assert.equal(toCm("40 m"), 4000);
  assert.equal(toCm("0.4"), 40);
  assert.equal(toCm(""), null);
  assert.equal(toCm("abc"), null);
  assert.equal(toCm("-3"), null);
});

test("centimetres are shown as plain meters", () => {
  assert.equal(m(9960), "99.6");
  assert.equal(m(10000), "100");
  assert.equal(m(1255), "12.55");
  assert.equal(m(5), "0.05");
  assert.equal(mtr(4000), "40 m");
  assert.equal(m(-40), "-0.4");
});
