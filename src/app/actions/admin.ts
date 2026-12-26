"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner, requireSupervisor, requireUser } from "@/lib/auth";
import { rackCode } from "@/lib/codes";
import { toCm } from "@/lib/meters";
import { saveSetting, getSettings, type Settings } from "@/lib/settings";
import { correctMeters, markDamaged, clearDamaged, TrackError } from "@/lib/services/tracking";
import { GSTIN_RE } from "@/lib/gst";
import { run } from "./result";

const fail = (k: string, p?: Record<string, string | number>): never => {
  throw new TrackError({ k, p });
};

// ---- users (owner)
export async function saveUser(input: { id?: number; name: string; phone?: string; role: "OWNER" | "SUPERVISOR" | "STAFF"; pin?: string; active: boolean }) {
  const me = await requireOwner();
  const r = await run(async () => {
    if (!input.name.trim()) fail("Enter a name");
    if (input.pin && !/^\d{4}$/.test(input.pin)) fail("PIN must be 4 digits");
    if (!input.id && !input.pin) fail("Set a PIN for the new login");
    if (input.id === me.uid && (input.role !== "OWNER" || !input.active)) fail("You can't remove your own owner login");
    const data = {
      name: input.name.trim(), phone: input.phone?.trim() || null, role: input.role, active: input.active,
      ...(input.pin ? { pinHash: await bcrypt.hash(input.pin, 10), failedTries: 0, lockedUntil: null } : {}),
    };
    if (input.id) await prisma.user.update({ where: { id: input.id }, data });
    else await prisma.user.create({ data: { ...data, pinHash: data.pinHash! } });
    return {};
  });
  revalidatePath("/settings");
  return r;
}

// ---- racks (supervisor)
export async function addRacks(input: { row: string; shelves: number }) {
  await requireSupervisor();
  const r = await run(async () => {
    const row = input.row.trim().toUpperCase();
    if (!/^[A-Z0-9]{1,6}$/.test(row)) fail("Rack name: letters and numbers only, like A01");
    if (!(input.shelves >= 1 && input.shelves <= 20)) fail("Shelves: 1 to 20");
    const codes: string[] = [];
    for (let s = 1; s <= input.shelves; s++) {
      const code = rackCode(row, s);
      await prisma.rack.upsert({ where: { code }, create: { code, row, shelf: s }, update: { active: true } });
      codes.push(code);
    }
    return { codes };
  });
  revalidatePath("/racks");
  return r;
}

/**
 * A spot that isn't a rack, like the open area or under the cutting table. It gets a rack-style
 * code (OPEN gives K-OPEN-1) and a label, and is scanned the same way as a rack.
 */
export async function addSpot(input: { name: string; short: string }) {
  await requireSupervisor();
  const r = await run(async () => {
    const name = input.name.trim();
    const row = input.short.trim().toUpperCase();
    if (!name) fail("Write the spot's name, like Open area");
    if (!/^[A-Z]{2,6}$/.test(row)) fail("Short code: 2 to 6 letters, like OPEN or TABLE");
    const code = rackCode(row, 1);
    const old = await prisma.rack.findUnique({ where: { code } });
    if (old && old.active && old.name !== name) fail(old.name ? "{code} is already used for {name}" : "{code} is already used by a rack", { code, name: old.name ?? "" });
    await prisma.rack.upsert({ where: { code }, create: { code, row, shelf: 1, name }, update: { active: true, name } });
    return { codes: [code] };
  });
  revalidatePath("/racks");
  return r;
}

export async function setRackActive(id: number, active: boolean) {
  await requireSupervisor();
  return run(async () => {
    if (!active) {
      const n = await prisma.item.count({ where: { rackId: id } });
      if (n) fail("This rack still holds {n} pieces. Move them first", { n });
    }
    await prisma.rack.update({ where: { id }, data: { active } });
    revalidatePath("/racks");
    return {};
  });
}

// ---- merchants (supervisor)
export async function saveMerchant(input: { id?: number; name: string; gstin?: string; phone?: string; city?: string }) {
  await requireSupervisor();
  const r = await run(async () => {
    if (!input.name.trim()) fail("Enter the merchant's name");
    const gstin = input.gstin?.trim().toUpperCase() || null;
    if (gstin && !GSTIN_RE.test(gstin)) fail("That GSTIN doesn't look right");
    const data = { name: input.name.trim(), gstin, phone: input.phone?.trim() || null, city: input.city?.trim() || null };
    if (input.id) await prisma.merchant.update({ where: { id: input.id }, data });
    else await prisma.merchant.create({ data });
    return {};
  });
  revalidatePath("/settings");
  return r;
}

// ---- settings (owner)
export async function saveSettings(input: { trimM: string; trimSuiting: boolean; alertDays: number; categories: string; platforms: string; dispatchTypes: string; returnReasons: string; destinations: Settings["destinations"] }) {
  await requireOwner();
  const r = await run(async () => {
    const trim = toCm(input.trimM);
    if (trim === null || trim < 0 || trim > 500) fail("Trim: a number of meters, like 0.4");
    if (!(input.alertDays >= 1 && input.alertDays <= 365)) fail("Alert days: 1 to 365");
    const list = (s: string) => s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    const categories = list(input.categories);
    if (!categories.length) fail("Keep at least one category");
    const current = await getSettings();
    // Categories already used on pieces can't be removed.
    const used = await prisma.item.findMany({ where: { category: { notIn: categories } }, select: { category: true }, distinct: ["category"] });
    if (used.length) fail("Category {c} is used on pieces, so it can't be removed", { c: used.map((u) => u.category).join(", ") });
    const dests = input.destinations.map((d) => ({ ...d, label: d.label.trim() || d.key, refLabel: d.refLabel.trim() || "Reference" }));
    for (const d of current.destinations) if (!dests.find((x) => x.key === d.key)) fail("Destinations can be renamed but not removed");
    await saveSetting("trimCm", trim!);
    await saveSetting("trimSuiting", input.trimSuiting);
    await saveSetting("alertDays", input.alertDays);
    await saveSetting("categories", categories);
    await saveSetting("platforms", list(input.platforms));
    await saveSetting("dispatchTypes", list(input.dispatchTypes));
    await saveSetting("returnReasons", list(input.returnReasons));
    await saveSetting("destinations", dests);
    return {};
  });
  revalidatePath("/settings");
  return r;
}

// ---- fixes on a piece
export async function correctMetersAction(code: string, meters: string, note: string) {
  const u = await requireSupervisor();
  const cm = toCm(meters);
  const r = await run(async () => {
    if (cm === null) fail("Enter the meters, like 42.5");
    return correctMeters(code, cm!, note, u.uid);
  });
  revalidatePath(`/item/${code}`);
  return r;
}

export async function markDamagedAction(code: string, note: string) {
  const u = await requireSupervisor();
  const r = await run(() => markDamaged(code, note, u.uid));
  revalidatePath(`/item/${code}`);
  return r;
}

export async function clearDamagedAction(code: string, note: string) {
  const u = await requireSupervisor();
  const r = await run(() => clearDamaged(code, note, u.uid));
  revalidatePath(`/item/${code}`);
  return r;
}

// ---- Manage (the client, Dec 26): locations, categories and godowns, from one page

/** Anyone can add a category while entering rolls; it is then in every list. */
export async function addCategory(name: string) {
  await requireUser();
  const r = await run(async () => {
    const c = name.trim().toUpperCase().replace(/\s+/g, " ");
    if (!c || c.length > 20) fail("Category: 1 to 20 letters or numbers");
    const s = await getSettings();
    if (!s.categories.includes(c)) await saveSetting("categories", [...s.categories, c]);
    return { category: c };
  });
  revalidatePath("/manage");
  return r;
}

export async function removeCategory(name: string) {
  await requireSupervisor();
  const r = await run(async () => {
    const s = await getSettings();
    const n = await prisma.item.count({ where: { category: name, status: { notIn: ["SENT", "FINISHED"] } } });
    if (n) fail("{n} pieces in stock still have category {c}", { n, c: name });
    await saveSetting("categories", s.categories.filter((c) => c !== name));
    return {};
  });
  revalidatePath("/manage");
  return r;
}

/** Racks numbered from..to, like K-01 to K-39, one location each (no shelves). */
export async function addNumberedRacks(input: { from: number; to: number }) {
  await requireSupervisor();
  const r = await run(async () => {
    if (!(input.from >= 1 && input.to >= input.from && input.to <= 999)) fail("Rack numbers: from 1 up to 999");
    const codes: string[] = [];
    for (let n = input.from; n <= input.to; n++) {
      const row = String(n).padStart(2, "0");
      const code = `K-${row}`;
      await prisma.rack.upsert({ where: { code }, create: { code, row, shelf: 0 }, update: { active: true } });
      codes.push(code);
    }
    return { codes };
  });
  revalidatePath("/manage");
  revalidatePath("/racks");
  return r;
}

export async function renameLocation(id: number, name: string) {
  await requireSupervisor();
  const r = await run(async () => {
    await prisma.rack.update({ where: { id }, data: { name: name.trim() || null } });
    return {};
  });
  revalidatePath("/manage");
  revalidatePath("/racks");
  return r;
}

/** A godown with no locations inside (like Godown 2): pieces sent there stay in stock. */
export async function addGodown(label: string) {
  await requireSupervisor();
  const r = await run(async () => {
    const name = label.trim();
    if (!name) fail("Write the godown's name");
    const s = await getSettings();
    if (s.destinations.some((d) => d.label.toLowerCase() === name.toLowerCase())) fail("{name} is already in the list", { name });
    let n = 2;
    while (s.destinations.some((d) => d.key === `wh${n}`)) n++;
    await saveSetting("destinations", [...s.destinations, { key: `wh${n}`, label: name, refLabel: "Note (if any)", refRequired: false, watch: false, suiting: true, store: true }]);
    return {};
  });
  revalidatePath("/manage");
  return r;
}

export async function removeGodown(key: string) {
  await requireSupervisor();
  const r = await run(async () => {
    const s = await getSettings();
    const d = s.destinations.find((x) => x.key === key);
    if (!d?.store) fail("Only a godown can be removed here");
    const n = await prisma.item.count({ where: { status: "AT_VADGAON", destination: key } });
    if (n) fail("{n} pieces are still at {name}. Bring them back first", { n, name: d!.label });
    if (key === "vadgaon") fail("Godown 2 can be renamed in Settings, not removed");
    await saveSetting("destinations", s.destinations.filter((x) => x.key !== key));
    return {};
  });
  revalidatePath("/manage");
  return r;
}

/** A label printer on the shop Wi-Fi (ZPL on port 9100). Empty host: print from the browser. */
export async function savePrinter(input: { host: string; port: number }) {
  await requireOwner();
  const r = await run(async () => {
    const host = input.host.trim();
    if (host && !/^[a-zA-Z0-9.-]{1,253}$/.test(host)) fail("Printer address: an IP like 192.168.1.50");
    if (!(input.port >= 1 && input.port <= 65535)) fail("Port: 1 to 65535");
    await saveSetting("printerHost", host);
    await saveSetting("printerPort", input.port);
    return {};
  });
  revalidatePath("/manage");
  return r;
}
