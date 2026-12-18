"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { str, int, optStr, fail, done } from "@/lib/form";
import { applyPendingForSku, inspectReturn, syncLineStock } from "@/lib/channels/importer";
import { syncAllChannels } from "@/lib/channels/api";
import { StockError } from "@/lib/services/stock";
import { d } from "@/lib/decimal";
import type { ChannelOrderStatus } from "@prisma/client";

export async function saveSku(form: FormData) {
  const user = await requireUser();
  const back = str(form, "back") || "/channels/skus";
  let applied = 0;
  try {
    const channelId = Number(str(form, "channelId"));
    const platformSku = str(form, "platformSku");
    const articleId = int(form, "articleId");
    const metersPerUnit = d(str(form, "metersPerUnit"));
    if (!platformSku) throw new StockError("Enter the platform SKU");
    if (!articleId) throw new StockError("Pick the article this SKU is cut from");
    if (metersPerUnit.lte(0)) throw new StockError("Enter how many meters one unit uses");
    const data = { articleId, metersPerUnit, title: optStr(form, "title"), rackId: int(form, "rackId") };
    const sku = await prisma.channelSku.upsert({
      where: { channelId_platformSku: { channelId, platformSku } },
      create: { channelId, platformSku, ...data },
      update: data,
    });
    applied = await applyPendingForSku(sku.id, user.uid);
  } catch (e) { fail(back, e); }
  revalidatePath("/channels");
  done(back, applied ? `SKU saved. ${applied} earlier order line(s) now take stock from this article.` : "SKU saved");
}

export async function deleteSku(form: FormData) {
  await requireUser();
  const id = Number(str(form, "id"));
  const used = await prisma.channelOrderLine.count({ where: { channelSkuId: id } });
  if (used) fail("/channels/skus", new StockError("This SKU is on orders already, so it can't be removed. Edit it instead."));
  await prisma.channelSku.delete({ where: { id } });
  done("/channels/skus", "SKU removed");
}

export async function inspectAction(form: FormData) {
  const user = await requireUser();
  try {
    await inspectReturn({
      returnId: Number(str(form, "returnId")), condition: str(form, "condition") === "GOOD" ? "GOOD" : "DAMAGED",
      rackId: int(form, "rackId"), note: optStr(form, "note"), userId: user.uid,
    });
  } catch (e) { fail("/returns", e); }
  revalidatePath("/");
  done("/returns", str(form, "condition") === "GOOD" ? "Return put back on the rack" : "Return marked damaged");
}

export async function setOrderStatus(form: FormData) {
  const user = await requireUser();
  const id = Number(str(form, "orderId"));
  const status = str(form, "status") as ChannelOrderStatus;
  try {
    if (!["PENDING", "SHIPPED", "DELIVERED", "CANCELLED"].includes(status)) throw new StockError("Pick a status");
    await prisma.$transaction(async (tx) => {
      const order = await tx.channelOrder.update({ where: { id }, data: { status }, include: { lines: true, channel: true } });
      for (const l of order.lines) await syncLineStock(tx, l.id, status, order.channel.defaultRackId, user.uid);
    });
  } catch (e) { fail(`/channels/orders/${id}`, e); }
  done(`/channels/orders/${id}`, "Status updated");
}

export async function syncNow(form: FormData) {
  const user = await requireUser();
  const code = str(form, "code");
  const res = await syncAllChannels({ userId: user.uid, codes: code ? [code] : undefined });
  const msg = res.map((r) => `${r.channel}: ${r.message}`).join(" · ") || "No API channels to sync";
  if (res.some((r) => !r.ok)) fail("/channels", new StockError(msg));
  done("/channels", msg);
}

export async function saveChannel(form: FormData) {
  await requireUser();
  const id = Number(str(form, "id"));
  await prisma.channel.update({ where: { id }, data: { defaultRackId: int(form, "defaultRackId") } });
  done("/channels/skus", "Dispatch rack saved");
}
