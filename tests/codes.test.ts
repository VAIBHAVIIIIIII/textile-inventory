import { test } from "node:test";
import assert from "node:assert/strict";
import { ALPHABET, childCode, isValidTopCode, newTopCode, parseScan } from "../src/lib/codes";

test("new roll and suiting codes look right and pass their own check", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i++) {
    const r = newTopCode("R");
    assert.match(r, /^R[0-9A-HJKMNP-TV-Z]{6}$/);
    assert.ok(isValidTopCode(r), r);
    seen.add(r);
  }
  assert.ok(seen.size > 1990, "codes should almost never repeat");
  assert.match(newTopCode("S"), /^S/);
});

test("codes never contain I, L, O or U", () => {
  for (const ch of "ILOU") assert.ok(!ALPHABET.includes(ch));
  assert.equal(ALPHABET.length, 32);
});

test("the check character catches every single wrong character", () => {
  for (let n = 0; n < 200; n++) {
    const code = newTopCode("R");
    for (let pos = 1; pos < code.length; pos++) {
      for (const ch of ALPHABET) {
        if (ch === code[pos]) continue;
        const bad = code.slice(0, pos) + ch + code.slice(pos + 1);
        assert.equal(isValidTopCode(bad), false, `${code} -> ${bad}`);
      }
    }
  }
});

test("the check character catches most swapped neighbours", () => {
  let caught = 0, total = 0;
  for (let n = 0; n < 500; n++) {
    const code = newTopCode("R");
    for (let pos = 1; pos < code.length - 1; pos++) {
      if (code[pos] === code[pos + 1]) continue;
      total++;
      const sw = code.slice(0, pos) + code[pos + 1] + code[pos] + code.slice(pos + 2);
      if (!isValidTopCode(sw)) caught++;
    }
  }
  assert.ok(caught / total > 0.95, `caught ${caught}/${total}`);
});

test("scans are read as racks, items or typing mistakes", () => {
  const code = newTopCode("R");
  assert.deepEqual(parseScan(` ${code.toLowerCase()} `), { type: "item", code, top: code, depth: 0 });
  assert.deepEqual(parseScan(`${code}-3`), { type: "item", code: `${code}-03`, top: code, depth: 1 });
  assert.deepEqual(parseScan(`${code}-01-02`), { type: "item", code: `${code}-01-02`, top: code, depth: 2 });
  assert.deepEqual(parseScan(`${code}-01-02-03`), { type: "item", code: `${code}-01-02-03`, top: code, depth: 3 });
  assert.equal(parseScan(`${code}-01-02-03-04`).type, "typo");
  assert.deepEqual(parseScan("k-a01-3"), { type: "rack", code: "K-A01-3" });
  assert.deepEqual(parseScan("KA01-03"), { type: "rack", code: "K-A01-3" });
  assert.deepEqual(parseScan("k-open-1"), { type: "rack", code: "K-OPEN-1" }, "spots scan like racks");
  assert.deepEqual(parseScan("k-07"), { type: "rack", code: "K-07" }, "racks numbered 1 to 39 have no shelf");
  assert.deepEqual(parseScan("K-39"), { type: "rack", code: "K-39" });
  assert.equal(parseScan("R12345").type, "typo");
  assert.equal(parseScan("hello").type, "unknown");
  // O typed for 0 is mended
  const withZero = code.includes("0") ? code : null;
  if (withZero) assert.equal(parseScan(withZero.replace(/0/g, "O")).type, "item");
});

test("child codes", () => {
  assert.equal(childCode("R7KQ2M4", 1), "R7KQ2M4-01");
  assert.equal(childCode("R7KQ2M4-01", 12), "R7KQ2M4-01-12");
  assert.throws(() => childCode("R7KQ2M4", 100));
});
