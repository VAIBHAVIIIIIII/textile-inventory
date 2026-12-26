"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import type { ItemStatus, Prisma } from "@prisma/client";
import { requireUser, isOwner } from "@/lib/auth";
import { MAX_DEPTH, parseScan } from "@/lib/codes";
import * as svc from "@/lib/services/tracking";
import { run, localize } from "./result";
import { getLang } from "@/lib/lang";

export async function lookupAction(raw: string) {
  await requireUser();
  return localize(await getLang(), await svc.lookup(raw));
}

export async function putAwayAction(rack: string, item: string) {
  const u = await requireUser();
  return run(() => svc.putAway(rack, item, u.uid));
}

export async function takeOutAction(item: string, rack: string, resolution?: "found_here" | "look_again") {
  const u = await requireUser();
  return run(async () => {
    const r = await svc.takeOut(item, rack, u.uid, resolution);
    return { result: r };
  });
}

export async function cutAction(input: svc.CutInput) {
  const u = await requireUser();
  const r = await run(() => svc.cut(input, u.uid));
  revalidatePath("/stock");
  return r;
}

export async function sendAction(input: svc.SendInput) {
  const u = await requireUser();
  return run(() => svc.send(input, u.uid));
}

export async function returnAction(input: svc.ReturnInput) {
  const u = await requireUser();
  return run(() => svc.returnPiece(input, u.uid));
}

export async function logLabelsAction(codes: string[]) {
  const u = await requireUser();
  return run(async () => {
    await svc.logLabels(codes.slice(0, 500), u.uid);
    return {};
  });
}

/** For Send and Return: what a scanned piece is, before it goes on the list. */
export async function pieceInfo(raw: string) {
  await requireUser();
  return localize(await getLang(), await svc.lookup(raw));
}

/**
 * For Cut: list what still has meters to cut, found by our roll code or by scanning a rack or spot
 * (every roll and piece in it). The owner can also type the mill's material no.; staff never search
 * by mill numbers, so they can't link one to our code.
 */
export async function findRollsToCut(query: string) {
  const u = await requireUser();
  const q = query.trim();
  if (!q) return [];
  const p = parseScan(q);
  const cuttable = {
    leftCm: { gt: 0 },
    status: { in: ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "RETURNED"] as ItemStatus[] },
    depth: { lt: MAX_DEPTH },
  } satisfies Prisma.ItemWhereInput;
  const include = { rack: { select: { code: true } } } as const;
  let items;
  if (p.type === "rack") {
    items = await prisma.item.findMany({ where: { ...cuttable, rack: { code: p.code } }, include, orderBy: [{ code: "asc" }], take: 80 });
  } else {
    const where: Prisma.ItemWhereInput | null =
      p.type === "item"
        ? { code: p.code }
        : isOwner(u)
          ? { millRef: { OR: [{ materialNo: { equals: q, mode: "insensitive" } }, { millBarcode: { equals: q, mode: "insensitive" } }] } }
          : null;
    if (!where) return [];
    const roots = await prisma.item.findMany({ where, select: { id: true, code: true } });
    if (!roots.length) return [];
    // The piece itself plus everything cut from it that still has meters.
    items = await prisma.item.findMany({
      where: { ...cuttable, OR: roots.flatMap((r) => [{ id: r.id }, { code: { startsWith: `${r.code}-` } }]) },
      include,
      orderBy: [{ code: "asc" }],
      take: 60,
    });
  }
  return items.map((i) => ({ code: i.code, kind: i.kind, leftCm: i.leftCm, usableCm: i.usableCm, rack: i.rack?.code ?? null, status: i.status, category: i.category, count: i.count }));
}

/** Every location, for picking one from a list when there is no scanner or the label is torn. */
export async function locationChoicesAction() {
  await requireUser();
  const racks = await prisma.rack.findMany({ where: { active: true }, select: { code: true, name: true }, orderBy: [{ godown: "asc" }, { row: "asc" }, { shelf: "asc" }] });
  return racks.map((r) => ({ value: r.code, label: r.name ? `${r.code} · ${r.name}` : r.code }));
}
