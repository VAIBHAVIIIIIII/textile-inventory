import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { dayRange, istDay } from "./dates";
import { getSettings, type Settings } from "./settings";
import { whereLabel } from "./stockQuery";

export const CHANNELS = ["dispatch", "online", "retail"] as const;
export type Channel = (typeof CHANNELS)[number];

/** This month so far, as the default range. */
export function monthRange() {
  const today = istDay();
  return { from: `${today.slice(0, 8)}01`, to: today };
}

/**
 * What went out on one channel in a date range: every piece sent there, with totals, a line per
 * day, and a line per customer (dispatch) or per site (online). Built from the send events, so a
 * piece that came back later still counts on the day it went.
 */
export async function salesReport(ch: Channel, from: string, to: string, q?: string) {
  const { start, end } = dayRange(from, to);
  const needle = q?.trim();
  const where: Prisma.EventWhereInput = {
    type: "SENT", destination: ch, at: { gte: start, lt: end },
    ...(needle
      ? { OR: [{ item: { code: { startsWith: needle.toUpperCase() } } }, { item: { rollNo: needle.toUpperCase() } }, { reference: { contains: needle, mode: "insensitive" } }, { item: { delivery: { customer: { OR: [{ name: { contains: needle, mode: "insensitive" } }, { customerNo: needle.toUpperCase() }] } } } }, { item: { delivery: { notes: { some: { text: { contains: needle, mode: "insensitive" } } } } } }] }
      : {}),
  };
  const events = await prisma.event.findMany({
    where, orderBy: { at: "desc" }, take: 5000,
    include: { item: { select: { code: true, rollNo: true, kind: true, category: true, leftCm: true, platform: true, status: true, delivery: { select: { deliveryNo: true, customer: { select: { customerNo: true, name: true } } } } } } },
  });
  const lines = events.map((e) => ({
    at: e.at, day: istDay(e.at), code: e.item?.code ?? "", rollNo: e.item?.rollNo ?? null, kind: e.item?.kind ?? "ROLL", category: e.item?.category ?? "",
    cm: e.cm ?? e.item?.leftCm ?? 0, reference: e.reference ?? "", platform: e.item?.platform ?? null,
    customer: e.item?.delivery?.customer ? `${e.item.delivery.customer.customerNo} · ${e.item.delivery.customer.name}` : null,
    back: e.item?.status !== "SENT",
  }));
  const group = (key: (l: (typeof lines)[number]) => string) => {
    const m = new Map<string, { pieces: number; cm: number }>();
    for (const l of lines) {
      const k = key(l);
      const g = m.get(k) ?? { pieces: 0, cm: 0 };
      g.pieces++;
      g.cm += l.cm;
      m.set(k, g);
    }
    return [...m.entries()].map(([k, v]) => ({ key: k, ...v }));
  };
  return {
    lines,
    pieces: lines.length,
    cm: lines.reduce((a, l) => a + l.cm, 0),
    byDay: group((l) => l.day).sort((a, b) => b.key.localeCompare(a.key)),
    byWho: group((l) => (ch === "dispatch" ? l.customer ?? "No customer" : ch === "online" ? l.platform ?? "Not given" : l.category ? `Category ${l.category}` : "—")).sort((a, b) => b.cm - a.cm),
  };
}

const IN_STOCK = ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "RETURNED", "DAMAGED"] as const;

/** Current stock at a glance: totals, and by place, form, category and cloth. */
export async function stockSummary(s?: Settings) {
  const set = s ?? (await getSettings());
  const items = await prisma.item.findMany({
    where: { status: { in: [...IN_STOCK] } },
    select: { code: true, kind: true, category: true, leftCm: true, status: true, destination: true, deliveryId: true, rack: { select: { code: true, name: true } } },
  });
  const add = (m: Map<string, { pieces: number; cm: number }>, k: string, cm: number) => {
    const g = m.get(k) ?? { pieces: 0, cm: 0 };
    g.pieces++;
    g.cm += cm;
    m.set(k, g);
  };
  const place = new Map<string, { pieces: number; cm: number }>(), form = new Map<string, { pieces: number; cm: number }>(), cat = new Map<string, { pieces: number; cm: number }>(), cloth = new Map<string, { pieces: number; cm: number }>();
  for (const i of items) {
    const p = i.deliveryId ? "Ready for dispatch" : i.status === "AT_VADGAON" ? whereLabel(i, set) : i.rack ? (i.rack.name ? "Open area" : "Racks") : i.status === "OUT_OF_RACK" ? "Taken out" : "No location yet";
    add(place, p, i.leftCm);
    add(form, i.kind, i.leftCm);
    add(cat, i.category, i.leftCm);
    add(cloth, i.code.startsWith("S") ? "Suiting" : "Shirting", i.leftCm);
  }
  const list = (m: Map<string, { pieces: number; cm: number }>) => [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.cm - a.cm);
  return { pieces: items.length, cm: items.reduce((a, i) => a + i.leftCm, 0), place: list(place), form: list(form), category: list(cat).sort((a, b) => a.key.localeCompare(b.key)), cloth: list(cloth) };
}

/**
 * Which merchant's meters are often wrong: every re-measure on a roll (or a piece cut from it)
 * is traced back to the merchant who sent the roll.
 */
export async function merchantReport() {
  const [rolls, fixes] = await Promise.all([
    prisma.item.findMany({ where: { depth: 0, inwardId: { not: null } }, select: { code: true, millCm: true, inward: { select: { merchant: { select: { id: true, name: true } } } } } }),
    prisma.event.findMany({ where: { type: "CORRECTION", deltaCm: { not: null } }, select: { deltaCm: true, item: { select: { code: true } } } }),
  ]);
  const byCode = new Map(rolls.map((r) => [r.code, r]));
  const m = new Map<number, { name: string; rolls: number; millCm: number; wrongRolls: Set<string>; fixes: number; shortCm: number; overCm: number }>();
  for (const r of rolls) {
    const mm = r.inward!.merchant;
    const g = m.get(mm.id) ?? { name: mm.name, rolls: 0, millCm: 0, wrongRolls: new Set<string>(), fixes: 0, shortCm: 0, overCm: 0 };
    g.rolls++;
    g.millCm += r.millCm ?? 0;
    m.set(mm.id, g);
  }
  for (const f of fixes) {
    const root = f.item?.code.split("-")[0];
    const r = root ? byCode.get(root) : null;
    if (!r) continue;
    const g = m.get(r.inward!.merchant.id)!;
    g.fixes++;
    g.wrongRolls.add(root!);
    if ((f.deltaCm ?? 0) < 0) g.shortCm += -f.deltaCm!;
    else g.overCm += f.deltaCm!;
  }
  return [...m.entries()]
    .map(([id, g]) => ({ id, name: g.name, rolls: g.rolls, millCm: g.millCm, wrongRolls: g.wrongRolls.size, fixes: g.fixes, shortCm: g.shortCm, overCm: g.overCm, share: g.rolls ? g.wrongRolls.size / g.rolls : 0 }))
    .sort((a, b) => b.share - a.share || b.shortCm - a.shortCm);
}
