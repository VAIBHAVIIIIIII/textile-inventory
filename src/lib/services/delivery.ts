import type { Tx } from "../db";
import { prisma } from "../db";
import { mtr } from "../meters";
import { fail, say, tx, withRetry, findItem, checkDisposition, type DispositionExpectation } from "./tracking";

/**
 * Dispatch to a customer. A delivery gathers pieces (they wait in the open area), has the invoice,
 * the customer and a delivery no. (D-0001), and makes the packing list. Pieces taken off before it
 * goes (a last-minute cancel) stay in stock under their own codes and roll nos., to go back to a rack.
 */

async function nextNo(t: Tx, prefix: "C" | "D") {
  const last =
    prefix === "C"
      ? (await t.customer.findFirst({ where: { customerNo: { startsWith: "C-" } }, orderBy: { id: "desc" }, select: { customerNo: true } }))?.customerNo
      : (await t.delivery.findFirst({ where: { deliveryNo: { startsWith: "D-" } }, orderBy: { id: "desc" }, select: { deliveryNo: true } }))?.deliveryNo;
  const n = last ? parseInt(last.slice(2), 10) + 1 : 1;
  return `${prefix}-${String(n).padStart(4, "0")}`;
}

export type CustomerInput = { customerId?: number | null; customerNo?: string | null; name?: string | null; phone?: string | null; city?: string | null };

/**
 * The customer is known by name and/or customer code (the client, Jan 1). The phone is optional.
 * Finds by id, then by code, then by phone, then by exact name; otherwise adds the customer,
 * with the code typed or the next free one (C-0001).
 */
async function customerFor(t: Tx, c: CustomerInput) {
  if (c.customerId) {
    const found = await t.customer.findUnique({ where: { id: c.customerId } });
    if (!found) fail("That customer is not in the list");
    return found!;
  }
  const name = c.name?.trim().replace(/\s+/g, " ");
  const phone = c.phone?.replace(/[^\d+]/g, "") || null;
  const code = c.customerNo?.trim().toUpperCase().replace(/\s+/g, "") || null;
  if (code) {
    const byCode = await t.customer.findUnique({ where: { customerNo: code } });
    if (byCode) return byCode;
    if (!name) fail("No customer with code {code}. Type the name too to add them", { code });
    if (code.length > 20) fail("Customer code: up to 20 letters or numbers");
    return t.customer.create({ data: { customerNo: code, name: name!, phone, city: c.city?.trim() || null } });
  }
  if (!name) return null;
  const found =
    (phone ? await t.customer.findFirst({ where: { phone } }) : null) ??
    (await t.customer.findFirst({ where: { name: { equals: name, mode: "insensitive" }, ...(phone ? { phone } : {}) } }));
  if (found) return found;
  return t.customer.create({ data: { customerNo: await nextNo(t, "C"), name, phone, city: c.city?.trim() || null } });
}

/** No invoice no. here: the invoice is made after the delivery, and goes in as a comment. */
export type DeliveryInput = CustomerInput & { dispatchType?: string | null; note?: string | null };

export async function createDelivery(input: DeliveryInput, userId: number, addCode?: string, expected?: DispositionExpectation) {
  return withRetry(() =>
    tx(async (t) => {
      const customer = await customerFor(t, input);
      const d = await t.delivery.create({
        data: {
          deliveryNo: await nextNo(t, "D"), customerId: customer?.id ?? null,
          dispatchType: input.dispatchType?.trim() || null, note: input.note?.trim() || null, createdById: userId,
        },
      });
      if (addCode) await addPieceToDelivery(t, d, addCode, userId, expected);
      return { deliveryNo: d.deliveryNo, customerNo: customer?.customerNo ?? null };
    }),
  );
}

async function openDelivery(t: Tx, no: string) {
  const d = await t.delivery.findUnique({ where: { deliveryNo: no.trim().toUpperCase() } });
  if (!d) fail("No delivery {no}", { no });
  if (d!.status === "DISPATCHED") fail("Delivery {no} has already gone", { no: d!.deliveryNo });
  if (d!.status === "CANCELLED") fail("Delivery {no} was cancelled", { no: d!.deliveryNo });
  return d!;
}

export async function updateDelivery(no: string, input: DeliveryInput, userId: number) {
  return withRetry(() =>
    tx(async (t) => {
      const d = await openDelivery(t, no);
      const customer = input.customerId || input.name?.trim() || input.customerNo?.trim() ? await customerFor(t, input) : null;
      await t.delivery.update({
        where: { id: d.id },
        data: {
          dispatchType: input.dispatchType?.trim() || null, note: input.note?.trim() || null,
          ...(customer ? { customerId: customer.id } : {}),
        },
      });
      void userId;
      return { deliveryNo: d.deliveryNo, customerNo: customer?.customerNo ?? null };
    }),
  );
}

async function addPieceToDelivery(t: Tx, d: { id: number; deliveryNo: string }, raw: string, userId: number, expected?: DispositionExpectation) {
  const item = await findItem(t, raw);
  if (item.deliveryId === d.id) return { code: item.code, ...say("{code} is already on this delivery", { code: item.code }) };
  checkDisposition(item, expected);
  if (item.deliveryId) {
    const other = await t.delivery.findUnique({ where: { id: item.deliveryId }, select: { deliveryNo: true, status: true } });
    if (other?.status === "OPEN") fail("{code} is already on delivery {no}", { code: item.code, no: other.deliveryNo });
  }
  if (item.status === "SENT") fail("{code} was already sent", { code: item.code });
  if (item.status === "FINISHED" || item.leftCm <= 0) fail("{code} is used up", { code: item.code });
  if (item.status === "DAMAGED") fail("{code} is marked damaged", { code: item.code });
  await t.item.update({ where: { id: item.id }, data: { deliveryId: d.id } });
  await t.event.create({ data: { type: "DELIVERY_ADDED", itemId: item.id, reference: d.deliveryNo, cm: item.leftCm, userId } });
  return { code: item.code, ...say("{code} added to {no} ({m})", { code: item.code, no: d.deliveryNo, m: mtr(item.leftCm) }) };
}

export async function addToDelivery(no: string, raw: string, userId: number, expected?: DispositionExpectation) {
  return withRetry(() =>
    tx(async (t) => addPieceToDelivery(t, await openDelivery(t, no), raw, userId, expected)),
  );
}

/** A last-minute cancel of one piece: it stays in stock, with its own code and roll no., to go back to a rack. */
export async function removeFromDelivery(no: string, raw: string, userId: number) {
  return withRetry(() =>
    tx(async (t) => {
      const d = await openDelivery(t, no);
      const item = await findItem(t, raw);
      if (item.deliveryId !== d.id) fail("{code} is not on delivery {no}", { code: item.code, no: d.deliveryNo });
      await t.item.update({ where: { id: item.id }, data: { deliveryId: null } });
      await t.event.create({ data: { type: "DELIVERY_REMOVED", itemId: item.id, reference: d.deliveryNo, userId, note: "Cancelled before dispatch. Back in stock" } });
      return { code: item.code, ...say("{code} taken off {no}. It is back in stock: put it in a rack", { code: item.code, no: d.deliveryNo }) };
    }),
  );
}

export async function cancelDelivery(no: string, userId: number) {
  return withRetry(() =>
    tx(async (t) => {
      const d = await openDelivery(t, no);
      const items = await t.item.findMany({ where: { deliveryId: d.id }, select: { id: true } });
      for (const i of items) {
        await t.item.update({ where: { id: i.id }, data: { deliveryId: null } });
        await t.event.create({ data: { type: "DELIVERY_REMOVED", itemId: i.id, reference: d.deliveryNo, userId, note: "Delivery cancelled. Back in stock" } });
      }
      await t.delivery.update({ where: { id: d.id }, data: { status: "CANCELLED" } });
      return { deliveryNo: d.deliveryNo, back: items.length, ...say("Delivery {no} cancelled. {n} pieces are back in stock", { no: d.deliveryNo, n: items.length }) };
    }),
  );
}

/** The delivery is made: each piece leaves stock, marked with the delivery no. Dispatch and invoice come after. */
export async function dispatchDelivery(no: string, userId: number) {
  return withRetry(() =>
    tx(async (t) => {
      const d = await openDelivery(t, no);
      if (!d.customerId) fail("Add the customer's name or code first");
      const items = await t.item.findMany({ where: { deliveryId: d.id } });
      if (!items.length) fail("Add at least one piece");
      const now = new Date();
      const ref = d.deliveryNo;
      for (const i of items) {
        if (i.status === "SENT" || i.status === "FINISHED") fail("{code} can't go: it is {status}", { code: i.code, status: `@st_${i.status}` });
        await t.item.update({ where: { id: i.id }, data: { status: "SENT", destination: "dispatch", destRef: ref, platform: d.dispatchType, sentAt: now, rackId: null } });
        await t.event.create({ data: { type: "SENT", itemId: i.id, destination: "dispatch", reference: ref, cm: i.leftCm, fromRackId: i.rackId, userId, note: `Delivery ${d.deliveryNo}` } });
      }
      await t.delivery.update({ where: { id: d.id }, data: { status: "DISPATCHED", dispatchedAt: now } });
      return { deliveryNo: d.deliveryNo, pieces: items.length, ...say("Delivery {no} made: {n} pieces left stock", { no: d.deliveryNo, n: items.length }) };
    }),
  );
}

/** The packing list: unique no., roll no., meters and category of every piece on the delivery. */
export async function packingList(no: string) {
  const d = await prisma.delivery.findUnique({
    where: { deliveryNo: no.trim().toUpperCase() },
    include: {
      customer: true,
      createdBy: { select: { name: true } },
      notes: { include: { user: { select: { name: true } } }, orderBy: { at: "asc" } },
      items: { select: { code: true, rollNo: true, kind: true, category: true, leftCm: true, status: true, rack: { select: { code: true } } }, orderBy: { code: "asc" } },
    },
  });
  return d;
}

/**
 * A comment on a delivery, at any time, even after it was made or cancelled: invoice no.,
 * challan no., "delivery cancelled", anything. Kept with who wrote it and when; never edited.
 */
export async function addDeliveryNote(no: string, text: string, userId: number) {
  const v = text.trim().replace(/\s+/g, " ");
  if (!v) fail("Write the comment first");
  if (v.length > 300) fail("A comment can be up to 300 letters");
  const d = await prisma.delivery.findUnique({ where: { deliveryNo: no.trim().toUpperCase() } });
  if (!d) fail("No delivery {no}", { no });
  await prisma.deliveryNote.create({ data: { deliveryId: d!.id, text: v, userId } });
  return { deliveryNo: d!.deliveryNo, ...say("Comment added to {no}", { no: d!.deliveryNo }) };
}
