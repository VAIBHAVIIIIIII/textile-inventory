"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { str, optStr, int, dateOrNow, fail, done } from "@/lib/form";
import { createPurchase, createSale, recordPayment, type LineInput, type RollInput } from "@/lib/services/invoices";
import { StockError } from "@/lib/services/stock";
import { d } from "@/lib/decimal";
import { GSTIN_RE, stateFromGstin } from "@/lib/gst";

const text = (v: unknown) => (v === undefined || v === null ? "" : String(v).trim());

function readRawLines(form: FormData): Record<string, unknown>[] {
  let raw: unknown;
  try { raw = JSON.parse(str(form, "lines") || "[]"); } catch { throw new StockError("Couldn't read the bill lines"); }
  if (!Array.isArray(raw) || !raw.length) throw new StockError("Add at least one line with an article, rack and meters");
  return raw as Record<string, unknown>[];
}

function readLines(form: FormData): LineInput[] {
  return readRawLines(form).map((l) => ({
    articleId: Number(l.articleId), rackId: Number(l.rackId), meters: text(l.meters), ratePerM: text(l.ratePerM) || "0",
    lotNo: text(l.lotNo) || null, grade: text(l.grade) || null,
  }));
}

/**
 * A hand-written bill can list rolls under a line. The line's meters then have to be
 * the rolls' total, so the stock on the rack and the roll register always agree.
 */
function readPurchaseLines(form: FormData): { lines: LineInput[]; rolls: RollInput[] } {
  const raw = readRawLines(form);
  const lines = readLines(form);
  const rolls: RollInput[] = [];
  raw.forEach((l, i) => {
    const list = Array.isArray(l.rolls) ? (l.rolls as Record<string, unknown>[]) : [];
    if (!list.length) return;
    const line = lines[i];
    let total = 0;
    for (const r of list) {
      const meters = Number(text(r.meters));
      if (!text(r.rollNo)) throw new StockError(`Line ${i + 1}: every roll needs its roll no.`);
      if (!(meters > 0)) throw new StockError(`Line ${i + 1}: enter the meters of roll ${text(r.rollNo)}`);
      const wt = text(r.netWtKg);
      if (wt && !(Number(wt) >= 0)) throw new StockError(`Line ${i + 1}: the weight of roll ${text(r.rollNo)} isn't a number`);
      total += meters;
      rolls.push({
        rollNo: text(r.rollNo), articleId: line.articleId, rackId: line.rackId, lotNo: line.lotNo,
        grade: text(r.grade) || line.grade || null, meters, netWtKg: wt || null,
      });
    }
    line.meters = String(Math.round(total * 100) / 100);
  });
  return { lines, rolls };
}

export async function saleAction(form: FormData) {
  const user = await requireUser();
  let id = 0;
  try {
    const partyId = int(form, "partyId");
    if (!partyId) throw new StockError("Choose a customer");
    const inv = await createSale({
      partyId, date: dateOrNow(form, "date"), lines: readLines(form), notes: optStr(form, "notes"),
      paidAmount: str(form, "paidAmount") || 0, paymentMode: str(form, "paymentMode"), userId: user.uid,
    });
    id = inv.id;
  } catch (e) { fail("/sales/new", e); }
  revalidatePath("/");
  done(`/invoices/${id}`, "Bill saved and stock taken off the racks");
}

export async function purchaseAction(form: FormData) {
  const user = await requireUser();
  let id = 0;
  try {
    const partyId = int(form, "partyId");
    if (!partyId) throw new StockError("Choose a supplier");
    const { lines, rolls } = readPurchaseLines(form);
    const inv = await createPurchase({
      partyId, supplierInvoiceNo: str(form, "supplierInvoiceNo"), date: dateOrNow(form, "date"), lines, rolls,
      notes: optStr(form, "notes"), paidAmount: str(form, "paidAmount") || 0, paymentMode: str(form, "paymentMode"), userId: user.uid,
      poNo: optStr(form, "poNo"), transporter: optStr(form, "transporter"), lrNo: optStr(form, "lrNo"), ewayBillNo: optStr(form, "ewayBillNo"),
      packages: int(form, "packages"), netWtKg: str(form, "netWtKg") || null, grossWtKg: str(form, "grossWtKg") || null,
      freight: str(form, "freight") || 0,
    });
    id = inv.id;
  } catch (e) { fail("/purchases/new", e); }
  revalidatePath("/");
  done(`/invoices/${id}`, "Purchase saved and stock added to the racks");
}

export async function saveParty(form: FormData) {
  await requireUser();
  const id = int(form, "id");
  let savedId = id;
  try {
    const name = str(form, "name");
    if (!name) throw new StockError("Enter a name");
    const type = (["CUSTOMER", "SUPPLIER", "BOTH"].includes(str(form, "type")) ? str(form, "type") : "CUSTOMER") as "CUSTOMER" | "SUPPLIER" | "BOTH";
    const gstin = str(form, "gstin").toUpperCase();
    if (gstin && !GSTIN_RE.test(gstin)) throw new StockError("That GSTIN doesn't look right (15 characters, e.g. 24ABCDE1234F1Z5)");
    const data = {
      name, type, phone: optStr(form, "phone"), email: optStr(form, "email"), gstin: gstin || null,
      address: optStr(form, "address"), state: optStr(form, "state") || stateFromGstin(gstin), openingBalance: d(str(form, "openingBalance") || "0"),
    };
    if (id) await prisma.party.update({ where: { id }, data });
    else savedId = (await prisma.party.create({ data })).id;
  } catch (e) { fail(id ? `/parties/${id}/edit` : "/parties/new", e); }
  revalidatePath("/parties");
  done(`/parties/${savedId}`, id ? "Details updated" : "Added");
}

export async function paymentAction(form: FormData) {
  await requireUser();
  const partyId = Number(str(form, "partyId"));
  try {
    await recordPayment({
      partyId, direction: str(form, "direction") === "OUT" ? "OUT" : "IN", amount: str(form, "amount"), date: dateOrNow(form, "date"),
      mode: str(form, "mode"), reference: optStr(form, "reference"), invoiceId: int(form, "invoiceId"),
    });
  } catch (e) { fail(`/parties/${partyId}`, e); }
  done(`/parties/${partyId}`, "Payment recorded");
}
