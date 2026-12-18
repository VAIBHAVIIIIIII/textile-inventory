"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { str, int, optStr, fail, done } from "@/lib/form";
import { StockError } from "@/lib/services/stock";
import type { QueryCategory, QuerySource, QueryStatus } from "@prisma/client";

const CATS = ["SIZE", "COLOUR", "QUALITY", "DELIVERY", "RETURN", "BILLING", "OTHER"];
const SOURCES = ["WHATSAPP", "PHONE", "EMAIL", "MARKETPLACE", "WALK_IN"];

export async function createQuery(form: FormData) {
  const user = await requireUser();
  let id = 0;
  try {
    const subject = str(form, "subject");
    if (!subject) throw new StockError("Write what the customer asked");
    let orderId = int(form, "orderId");
    let channelId = int(form, "channelId");
    let articleId = int(form, "articleId");
    const orderRef = str(form, "orderRef");
    if (!orderId && orderRef) {
      const o = await prisma.channelOrder.findFirst({ where: { platformOrderId: orderRef }, include: { lines: { include: { channelSku: true } } } });
      if (!o) throw new StockError(`No marketplace order ${orderRef} found. Leave it blank or import the order first.`);
      orderId = o.id;
    }
    if (orderId) {
      const o = await prisma.channelOrder.findUniqueOrThrow({ where: { id: orderId }, include: { lines: { include: { channelSku: true } } } });
      channelId = o.channelId;
      articleId = articleId ?? o.lines.find((l) => l.channelSku)?.channelSku?.articleId ?? null;
    }
    const q = await prisma.query.create({
      data: {
        subject, customerName: optStr(form, "customerName"), customerContact: optStr(form, "customerContact"),
        source: (SOURCES.includes(str(form, "source")) ? str(form, "source") : "WHATSAPP") as QuerySource,
        category: (CATS.includes(str(form, "category")) ? str(form, "category") : "OTHER") as QueryCategory,
        channelId, orderId, articleId, assignedToId: int(form, "assignedToId") ?? user.uid,
        notes: str(form, "note") ? { create: { body: str(form, "note"), userId: user.uid } } : undefined,
      },
    });
    id = q.id;
  } catch (e) { fail("/queries/new", e); }
  revalidatePath("/queries");
  done(`/queries/${id}`, "Query logged");
}

export async function updateQuery(form: FormData) {
  const user = await requireUser();
  const id = Number(str(form, "id"));
  try {
    const q = await prisma.query.findUniqueOrThrow({ where: { id } });
    const status = (["OPEN", "WAITING", "CLOSED"].includes(str(form, "status")) ? str(form, "status") : q.status) as QueryStatus;
    const note = str(form, "note");
    const changes: string[] = [];
    if (status !== q.status) changes.push(`Status: ${status.toLowerCase()}`);
    const category = (CATS.includes(str(form, "category")) ? str(form, "category") : q.category) as QueryCategory;
    if (category !== q.category) changes.push(`Category: ${category.toLowerCase()}`);
    const assignedToId = int(form, "assignedToId");
    await prisma.query.update({
      where: { id },
      data: {
        status, category, assignedToId, articleId: int(form, "articleId") ?? q.articleId,
        closedAt: status === "CLOSED" ? (q.closedAt ?? new Date()) : null,
        notes: note || changes.length ? { create: { body: [note, changes.length ? `(${changes.join(", ")})` : ""].filter(Boolean).join(" "), userId: user.uid } } : undefined,
      },
    });
  } catch (e) { fail(`/queries/${id}`, e); }
  revalidatePath("/queries");
  done(`/queries/${id}`, "Query updated");
}
