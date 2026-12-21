"use server";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner, requireSupervisor } from "@/lib/auth";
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
    if (input.pin && !/^\d{4,6}$/.test(input.pin)) fail("PIN must be 4 to 6 digits");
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
  const u = await requireOwner();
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
