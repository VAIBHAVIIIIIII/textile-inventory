"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser, isOwner } from "@/lib/auth";
import * as dlv from "@/lib/services/delivery";
import type { DispositionExpectation } from "@/lib/services/tracking";
import { run } from "./result";

const fresh = (no?: string) => {
  revalidatePath("/dispatch");
  if (no) revalidatePath(`/dispatch/${no}`);
};

export async function createDeliveryAction(input: dlv.DeliveryInput, addCode?: string, expected?: DispositionExpectation) {
  const u = await requireUser();
  const r = await run(() => dlv.createDelivery(input, u.uid, addCode, expected));
  fresh();
  if (r.ok) redirect(`/dispatch/${r.deliveryNo}`);
  return r;
}

export async function updateDeliveryAction(no: string, input: dlv.DeliveryInput) {
  const u = await requireUser();
  const r = await run(() => dlv.updateDelivery(no, input, u.uid));
  fresh(no);
  return r;
}

export async function addToDeliveryAction(no: string, code: string, expected?: DispositionExpectation) {
  const u = await requireUser();
  const r = await run(() => dlv.addToDelivery(no, code, u.uid, expected));
  fresh(no);
  return r;
}

export async function removeFromDeliveryAction(no: string, code: string) {
  const u = await requireUser();
  const r = await run(() => dlv.removeFromDelivery(no, code, u.uid));
  fresh(no);
  return r;
}

export async function dispatchDeliveryAction(no: string) {
  const u = await requireUser();
  const r = await run(() => dlv.dispatchDelivery(no, u.uid));
  fresh(no);
  return r;
}

export async function cancelDeliveryAction(no: string) {
  const u = await requireUser();
  const r = await run(() => dlv.cancelDelivery(no, u.uid));
  fresh(no);
  return r;
}

/** Customers matching a name, phone or customer no., for picking one when starting a delivery. */
export async function findCustomers(q: string) {
  const u = await requireUser();
  const owner = isOwner(u);
  const v = q.trim();
  if (!v) return [];
  const digits = v.replace(/\D/g, "");
  return prisma.customer.findMany({
    // The phone is seen and searched by the owner only (the client, Jan 1).
    where: { OR: [{ name: { contains: v, mode: "insensitive" } }, { customerNo: { startsWith: v.toUpperCase() } }, ...(owner && digits.length >= 4 ? [{ phone: { contains: digits } }] : [])] },
    take: 8, orderBy: { name: "asc" }, select: { id: true, customerNo: true, name: true, phone: owner },
  }).then((rows) => rows.map((c) => ({ id: c.id, customerNo: c.customerNo, name: c.name, phone: owner ? c.phone ?? null : null })));
}

export async function addDeliveryNoteAction(no: string, text: string) {
  const u = await requireUser();
  const r = await run(() => dlv.addDeliveryNote(no, text, u.uid));
  fresh(no);
  return r;
}
