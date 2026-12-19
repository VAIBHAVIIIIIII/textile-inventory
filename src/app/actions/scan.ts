"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { parseScan } from "@/lib/codes";
import * as svc from "@/lib/services/tracking";
import { run } from "./result";

export async function lookupAction(raw: string) {
  await requireUser();
  return svc.lookup(raw);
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
  return svc.lookup(raw);
}

/**
 * For Cut: list the rolls that still have meters, found by our code or by the mill's
 * material no. Staff see our codes and meters, never the mill numbers themselves.
 */
export async function findRollsToCut(query: string) {
  await requireUser();
  const q = query.trim();
  if (!q) return [];
  const p = parseScan(q);
  const where =
    p.type === "item"
      ? { code: p.code }
      : { millRef: { OR: [{ materialNo: { equals: q, mode: "insensitive" as const } }, { millBarcode: { equals: q, mode: "insensitive" as const } }] } };
  const roots = await prisma.item.findMany({ where, select: { id: true, code: true } });
  if (!roots.length) return [];
  // The roll itself plus its tagas and thaans that still have meters.
  const items = await prisma.item.findMany({
    where: {
      OR: roots.flatMap((r) => [{ id: r.id }, { code: { startsWith: `${r.code}-` } }]),
      leftCm: { gt: 0 },
      status: { in: ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "RETURNED"] },
      depth: { lt: 2 },
    },
    include: { rack: { select: { code: true } } },
    orderBy: [{ code: "asc" }],
    take: 60,
  });
  return items.map((i) => ({ code: i.code, kind: i.kind, leftCm: i.leftCm, usableCm: i.usableCm, rack: i.rack?.code ?? null, status: i.status, category: i.category, count: i.count }));
}
