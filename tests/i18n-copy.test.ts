import { test } from "node:test";
import assert from "node:assert/strict";
import { translate, translateText } from "../src/lib/i18n";
import { COPY_EN } from "../src/lib/i18n-copy";
import { EVENT_WORD } from "../src/lib/eventWords";

test("location assignment uses the same professional wording on navigation, forms and old headings", () => {
  for (const key of ["putAway", "Put in rack", "Put in location", "Add to a location", "Now put it in a location"]) {
    assert.equal(translate("en", key), "Assign location");
  }
  assert.equal(translate("en", "putAwaySub"), "Select a roll, then its location");
  assert.equal(translate("en", "{code} placed in {rack}", { code: "R123", rack: "K-01" }), "R123 assigned to K-01");
  assert.equal(translate("en", "Put these rolls in racks →"), "Assign locations to these rolls →");
  assert.equal(EVENT_WORD.PUT_AWAY.text, "Location assigned");
});

test("professional copy preserves the actual workflow and customer's textile terms", () => {
  assert.equal(translate("en", "inward"), "Receive stock");
  assert.equal(translate("en", "takeOut"), "Take out");
  assert.equal(translate("en", "cut"), "Cut");
  assert.equal(translate("en", "send"), "Send");
  assert.equal(translate("en", "move"), "Move");
  assert.equal(translate("en", "find"), "Stock search");
  assert.equal(translate("en", "Merchant"), "Supplier");
  assert.equal(translate("en", "Kundli"), "Stock traceability");
  assert.equal(translate("en", "k_THAAN"), "Book fold");
  assert.equal(translate("en", "k_TAGA"), "Lump");
  assert.equal(translate("en", "k_CUT"), "Small length");
  assert.equal(translate("en", "st_RETURNED"), "Rebook");
  assert.equal(translate("en", "{n} to check", { n: 1 }), "1 exception to review");
  assert.equal(translate("en", "{n} to check", { n: 2 }), "2 exceptions to review");
});

test("English copy changes do not drop or add dynamic placeholders", () => {
  const vars = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort();
  for (const [key, copy] of Object.entries(COPY_EN)) {
    assert.deepEqual(vars(copy), vars(key), key);
  }
});

test("new localized labels resolve and existing saved notes remain legible", () => {
  assert.equal(translate("hi", "Assign location"), "जगह तय करें");
  assert.equal(translate("mr", "putAway"), "जागा निश्चित करा");
  assert.notEqual(translate("mr", EVENT_WORD.PUT_AWAY.text), EVENT_WORD.PUT_AWAY.text);
  assert.equal(translateText("en", "Customer requested blue fabric."), "Customer requested blue fabric.");
  assert.notEqual(translateText("mr", "Back after return"), "Back after return");
});
