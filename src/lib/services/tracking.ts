import { Prisma, type ItemKind, type ItemStatus } from "@prisma/client";
import { prisma, type Tx } from "../db";
import { childCode, MAX_CHILDREN, MAX_DEPTH, newTopCode, parseScan } from "../codes";
import { mtr } from "../meters";
import { getSettings, type Settings } from "../settings";

/** A mistake staff can fix (shown to them in plain words). */
export class TrackError extends Error {}

const fail = (msg: string): never => {
  throw new TrackError(msg);
};

type Db = Tx | typeof prisma;

async function tx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 });
}

/** Retry once when two people scan the same piece at the same moment. */
async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i < 2 && e instanceof Prisma.PrismaClientKnownRequestError && (e.code === "P2034" || e.code === "P2002")) continue;
      throw e;
    }
  }
}

const itemWithRack = { rack: true } satisfies Prisma.ItemInclude;

async function findItem(db: Db, raw: string) {
  const p = parseScan(raw);
  if (p.type === "typo") fail(p.message);
  if (p.type !== "item") fail(`${raw.trim() || "This"} is not a roll or piece code`);
  const code = (p as { code: string }).code;
  const item = await db.item.findUnique({ where: { code }, include: itemWithRack });
  if (!item) fail(`No roll or piece with code ${code}`);
  return item!;
}

async function findRack(db: Db, raw: string) {
  const p = parseScan(raw);
  if (p.type !== "rack") fail(`${raw.trim() || "This"} is not a rack code. Rack codes start with K-`);
  const rack = await db.rack.findUnique({ where: { code: p.code } });
  if (!rack) fail(`No rack with code ${p.code}`);
  if (!rack!.active) fail(`Rack ${p.code} is switched off`);
  return rack!;
}

const KIND_WORD: Record<ItemKind, string> = { ROLL: "roll", SUITING: "suiting", TAGA: "taga", THAAN: "thaan", CUT: "cut piece" };

// ---------------------------------------------------------------- lookup

export type ScanResult =
  | { type: "rack"; code: string; id: number; godown: string; name: string | null; itemCount: number }
  | { type: "item"; code: string; kind: ItemKind; status: ItemStatus; rack: string | null; leftCm: number; usableCm: number; category: string; destination: string | null }
  | { type: "error"; message: string };

export async function lookup(raw: string): Promise<ScanResult> {
  const p = parseScan(raw);
  if (p.type === "typo") return { type: "error", message: p.message };
  if (p.type === "unknown") return { type: "error", message: `${p.code || "This"} is not one of our codes` };
  if (p.type === "rack") {
    const rack = await prisma.rack.findUnique({ where: { code: p.code }, include: { _count: { select: { items: true } } } });
    if (!rack) return { type: "error", message: `No rack with code ${p.code}` };
    return { type: "rack", code: rack.code, id: rack.id, godown: rack.godown, name: rack.name, itemCount: rack._count.items };
  }
  const item = await prisma.item.findUnique({ where: { code: p.code }, include: itemWithRack });
  if (!item) return { type: "error", message: `No roll or piece with code ${p.code}` };
  return {
    type: "item", code: item.code, kind: item.kind, status: item.status, rack: item.rack?.code ?? null,
    leftCm: item.leftCm, usableCm: item.usableCm, category: item.category, destination: item.destination,
  };
}

// ---------------------------------------------------------------- inward

export type InwardRow = {
  materialNo?: string | null;
  rollNo?: string | null;
  batchNo?: string | null;
  millBarcode?: string | null;
  category: string;
  count?: number | null;
  construction?: string | null;
  finish?: string | null;
  remark?: string | null;
  millCm: number;
};

export type InwardInput = {
  merchantId?: number | null;
  merchantName?: string | null;
  invoiceNo: string;
  inwardDate: Date;
  kind: "ROLL" | "SUITING";
  note?: string | null;
  rows: InwardRow[];
};

async function uniqueTopCode(t: Tx, prefix: "R" | "S", taken: Set<string>) {
  for (let i = 0; i < 50; i++) {
    const code = newTopCode(prefix);
    if (taken.has(code)) continue;
    const exists = await t.item.findUnique({ where: { code }, select: { id: true } });
    if (!exists) {
      taken.add(code);
      return code;
    }
  }
  throw new Error("Could not draw a free code");
}

/** New delivery: every row becomes a roll (or suiting book fold) with our own random code. */
export async function createInward(input: InwardInput, userId: number, settings?: Settings) {
  const s = settings ?? (await getSettings());
  if (!input.invoiceNo.trim()) fail("Enter the invoice no.");
  if (!input.rows.length) fail("Add at least one roll");
  input.rows.forEach((r, i) => {
    if (!s.categories.includes(r.category)) fail(`Row ${i + 1}: choose a category`);
    if (!(r.millCm > 0)) fail(`Row ${i + 1}: enter the meters`);
    if (r.count !== null && r.count !== undefined && (!Number.isInteger(r.count) || r.count < 0)) fail(`Row ${i + 1}: count must be a whole number`);
  });
  const trim = input.kind === "ROLL" || s.trimSuiting ? s.trimCm : 0;
  input.rows.forEach((r, i) => {
    if (r.millCm - trim <= 0) fail(`Row ${i + 1}: ${mtr(r.millCm)} is not more than the ${mtr(trim)} trim`);
  });

  // The same mill roll entered twice is almost always a mistake.
  const seen = new Set<string>();
  for (const [i, r] of input.rows.entries()) {
    const key = [r.materialNo, r.rollNo, r.batchNo].map((x) => (x ?? "").trim().toUpperCase()).join("|");
    if (!r.rollNo?.trim()) continue;
    if (seen.has(key)) fail(`Row ${i + 1}: mill roll ${r.rollNo} is listed twice`);
    seen.add(key);
  }

  return withRetry(() =>
    tx(async (t) => {
      let merchantId = input.merchantId ?? null;
      if (!merchantId) {
        const name = input.merchantName?.trim();
        if (!name) fail("Choose the merchant");
        const m = await t.merchant.upsert({ where: { name: name! }, create: { name: name! }, update: {} });
        merchantId = m.id;
      }
      const dupInvoice = await t.inward.findUnique({ where: { merchantId_invoiceNo: { merchantId, invoiceNo: input.invoiceNo.trim() } } });
      if (dupInvoice) fail(`Invoice ${input.invoiceNo.trim()} from this merchant is already entered`);

      for (const r of input.rows) {
        if (!r.rollNo?.trim()) continue;
        const dup = await t.millRef.findFirst({
          where: {
            rollNo: { equals: r.rollNo.trim(), mode: "insensitive" },
            materialNo: r.materialNo?.trim() ? { equals: r.materialNo.trim(), mode: "insensitive" } : undefined,
            batchNo: r.batchNo?.trim() ? { equals: r.batchNo.trim(), mode: "insensitive" } : undefined,
          },
          include: { item: { select: { code: true } } },
        });
        if (dup) fail(`Mill roll ${r.rollNo} was already entered as ${dup.item.code}`);
      }

      const inward = await t.inward.create({
        data: { merchantId, invoiceNo: input.invoiceNo.trim(), inwardDate: input.inwardDate, note: input.note || null, createdById: userId },
      });
      const taken = new Set<string>();
      const codes: string[] = [];
      for (const r of input.rows) {
        const code = await uniqueTopCode(t, input.kind === "ROLL" ? "R" : "S", taken);
        const usable = r.millCm - trim;
        const item = await t.item.create({
          data: {
            code, kind: input.kind, inwardId: inward.id, category: r.category, count: r.count ?? null,
            construction: r.construction?.trim() || null, finish: r.finish?.trim() || null, remark: r.remark?.trim() || null,
            millCm: r.millCm, trimCm: trim, usableCm: usable, leftCm: usable, status: "RECEIVED", createdById: userId,
            millRef: {
              create: {
                materialNo: r.materialNo?.trim() || null, rollNo: r.rollNo?.trim() || null,
                batchNo: r.batchNo?.trim() || null, millBarcode: r.millBarcode?.trim() || null,
              },
            },
          },
        });
        await t.event.create({
          data: { type: "INWARD", itemId: item.id, cm: usable, userId, note: trim ? `${mtr(r.millCm)} from mill, ${mtr(trim)} trimmed` : null },
        });
        codes.push(code);
      }
      return { inwardId: inward.id, codes };
    }),
  );
}

// ---------------------------------------------------------------- put-away and moves

export type PutAwayResult = { ok: true; code: string; rack: string; moved: string | null; message: string };

/** Put-away: rack first, then the roll. A roll already in another rack is moved. */
export async function putAway(rackRaw: string, itemRaw: string, userId: number): Promise<PutAwayResult> {
  return withRetry(() =>
    tx(async (t) => {
      const rack = await findRack(t, rackRaw);
      const item = await findItem(t, itemRaw);
      if (item.status === "FINISHED") fail(`${item.code} is used up. Nothing is left on it`);
      // Older data marked Vadgaon pieces as sent; they can come back to a rack too.
      if (item.status === "SENT" && item.destination !== "vadgaon") {
        fail(`${item.code} was sent out (${item.destination}). Scan it on Return first`);
      }
      if (item.rackId === rack.id) {
        return { ok: true as const, code: item.code, rack: rack.code, moved: null, message: `${item.code} is already in ${rack.code}` };
      }
      const from = item.rack?.code ?? null;
      const fromVadgaon = item.status === "AT_VADGAON" || (item.status === "SENT" && item.destination === "vadgaon");
      const wasInRack = item.status === "IN_RACK" || (item.status === "DAMAGED" && item.rackId !== null);
      await t.item.update({
        where: { id: item.id },
        data: {
          rackId: rack.id,
          status: item.status === "DAMAGED" ? "DAMAGED" : "IN_RACK",
          destination: null, destRef: null, platform: null, sentAt: null,
        },
      });
      await t.event.create({
        data: {
          type: wasInRack ? "MOVED" : "PUT_AWAY", itemId: item.id, fromRackId: wasInRack ? item.rackId : null, toRackId: rack.id, userId,
          note: fromVadgaon ? "Back from Vadgaon" : item.status === "RETURNED" ? "Back after return" : null,
        },
      });
      return {
        ok: true as const, code: item.code, rack: rack.code, moved: wasInRack ? from : null,
        message: wasInRack ? `${item.code} moved from ${from} to ${rack.code}` : `${item.code} placed in ${rack.code}`,
      };
    }),
  );
}

// ---------------------------------------------------------------- take-out

export type TakeOutResult =
  | { ok: true; code: string; rack: string; message: string; warning?: boolean }
  | { ok: false; mismatch: true; code: string; listed: string | null; scanned: string; message: string };

/**
 * Take-out: roll first, then the rack it came from. When the two don't match, the mismatch is
 * logged and staff choose: put it back and look again, or record where it was really found.
 */
export async function takeOut(
  itemRaw: string,
  rackRaw: string,
  userId: number,
  resolution?: "found_here" | "look_again",
): Promise<TakeOutResult> {
  return withRetry(() =>
    tx(async (t) => {
      const item = await findItem(t, itemRaw);
      const rack = await findRack(t, rackRaw);
      if (item.status !== "IN_RACK" && !(item.status === "DAMAGED" && item.rackId)) {
        fail(`${item.code} is not in a rack right now (${statusWord(item.status)})`);
      }
      if (item.rackId === rack.id) {
        await t.item.update({ where: { id: item.id }, data: { status: item.status === "DAMAGED" ? "DAMAGED" : "OUT_OF_RACK", rackId: null } });
        await t.event.create({ data: { type: "TAKEN_OUT", itemId: item.id, fromRackId: rack.id, userId } });
        return { ok: true as const, code: item.code, rack: rack.code, message: `${item.code} taken out of ${rack.code}` };
      }
      const listed = item.rack?.code ?? null;
      if (!resolution) {
        await t.event.create({
          data: {
            type: "RACK_MISMATCH", itemId: item.id, fromRackId: item.rackId, toRackId: rack.id, warning: true, userId,
            note: `Listed in ${listed}, scanned at ${rack.code}`,
          },
        });
        return {
          ok: false as const, mismatch: true as const, code: item.code, listed, scanned: rack.code,
          message: `${item.code} is listed in ${listed}, you scanned ${rack.code}`,
        };
      }
      if (resolution === "look_again") {
        return { ok: true as const, code: item.code, rack: listed ?? "", message: `${item.code} stays listed in ${listed}. Put it back and look again`, warning: true };
      }
      await t.item.update({ where: { id: item.id }, data: { status: item.status === "DAMAGED" ? "DAMAGED" : "OUT_OF_RACK", rackId: null } });
      await t.event.create({
        data: { type: "TAKEN_OUT", itemId: item.id, fromRackId: rack.id, warning: true, userId, note: `Found in ${rack.code}, was listed in ${listed}` },
      });
      return { ok: true as const, code: item.code, rack: rack.code, message: `${item.code} taken out of ${rack.code} (was listed in ${listed})`, warning: true };
    }),
  );
}

// ---------------------------------------------------------------- cutting

export type CutInput = { parentCode: string; kind: "TAGA" | "THAAN" | "CUT"; cm: number; destination?: string | null };

/** A new child piece: takes the parent's code plus a two-digit number, and the meters off the parent. */
export async function cut(input: CutInput, userId: number) {
  if (!(input.cm > 0)) fail("Enter how many meters you are cutting");
  return withRetry(() =>
    tx(async (t) => {
      const parent = await findItem(t, input.parentCode);
      if (parent.status === "SENT") fail(`${parent.code} was sent out. It can't be cut`);
      if (parent.status === "FINISHED" || parent.leftCm <= 0) fail(`${parent.code} is used up. Nothing is left to cut`);
      if (parent.status === "DAMAGED") fail(`${parent.code} is on hold as damaged. Ask the supervisor first`);
      if (parent.depth >= MAX_DEPTH) fail(`${parent.code} has already been cut ${MAX_DEPTH} times from its roll. It can't be split further`);
      if (parent.nextChildNo > MAX_CHILDREN) fail(`${parent.code} already has ${MAX_CHILDREN} pieces`);
      if (input.cm > parent.leftCm) fail(`Only ${mtr(parent.leftCm)} is left on ${parent.code}. You entered ${mtr(input.cm)}`);

      const code = childCode(parent.code, parent.nextChildNo);
      const left = parent.leftCm - input.cm;
      const finished = left === 0;
      await t.item.update({
        where: { id: parent.id },
        data: {
          leftCm: left, nextChildNo: { increment: 1 },
          ...(finished ? { status: "FINISHED" as const, rackId: null } : {}),
        },
      });
      const child = await t.item.create({
        data: {
          code, kind: input.kind, parentId: parent.id, depth: parent.depth + 1, category: parent.category, count: parent.count,
          construction: parent.construction, finish: parent.finish, remark: parent.remark,
          usableCm: input.cm, leftCm: input.cm,
          // A piece cut at Vadgaon stays at Vadgaon until it is sent on or brought back.
          status: parent.status === "AT_VADGAON" ? "AT_VADGAON" : "OUT_OF_RACK",
          destination: parent.status === "AT_VADGAON" ? "vadgaon" : input.destination || null, createdById: userId,
        },
      });
      await t.event.create({
        data: {
          type: "CUT", itemId: parent.id, cm: input.cm, childCode: code, userId, fromRackId: finished ? parent.rackId : null,
          note: finished ? "Last meters cut, nothing left" : `${mtr(left)} left`,
        },
      });
      await t.event.create({
        data: { type: "CHILD_MADE", itemId: child.id, cm: input.cm, destination: input.destination || null, userId, note: `Cut from ${parent.code}` },
      });
      return { code, parent: parent.code, leftCm: left, finished, parentInRack: !finished && parent.status === "IN_RACK" ? parent.rack?.code ?? null : null };
    }),
  );
}

// ---------------------------------------------------------------- sending

export type SendInput = { codes: string[]; destination: string; reference?: string | null; platform?: string | null; note?: string | null };

export async function send(input: SendInput, userId: number) {
  const s = await getSettings();
  const dest = s.destinations.find((d) => d.key === input.destination);
  if (!dest) fail("Choose where it is going");
  if (!input.codes.length) fail("Scan at least one piece");
  if (dest!.refRequired && !input.reference?.trim()) fail(`Enter ${dest!.refLabel.toLowerCase()}`);
  if (dest!.key === "online" && !input.platform) fail("Choose Meesho, Amazon or Flipkart");
  if (dest!.key === "dispatch" && s.dispatchTypes.length && !input.platform) fail("Choose the dispatch type");
  // Online keeps the site, dispatch keeps the dispatch type, in the same field.
  const subType = dest!.key === "online" || dest!.key === "dispatch" ? input.platform?.trim() || null : null;
  const toVadgaon = dest!.key === "vadgaon";
  return withRetry(() =>
    tx(async (t) => {
      const done: string[] = [];
      for (const raw of input.codes) {
        const item = await findItem(t, raw);
        if (item.status === "SENT") fail(`${item.code} was already sent (${item.destination})`);
        if (toVadgaon && item.status === "AT_VADGAON") fail(`${item.code} is already at Vadgaon`);
        if (item.status === "FINISHED") fail(`${item.code} is used up`);
        if (item.status === "DAMAGED") fail(`${item.code} is marked damaged`);
        if (item.kind === "SUITING" && !dest!.suiting) fail(`Suiting can't go to ${dest!.label}`);
        await t.item.update({
          where: { id: item.id },
          data: {
            // Vadgaon is a second godown with no racks: pieces there are still stock.
            status: toVadgaon ? "AT_VADGAON" : "SENT", destination: dest!.key, destRef: input.reference?.trim() || null,
            platform: subType, sentAt: new Date(), rackId: null,
          },
        });
        await t.event.create({
          data: {
            type: "SENT", itemId: item.id, cm: item.leftCm, destination: dest!.key, fromRackId: item.rackId, userId,
            reference: [subType, input.reference?.trim()].filter(Boolean).join(" · ") || null,
            note: [
              item.rackId ? `Taken straight from ${item.rack?.code}` : null,
              item.status === "AT_VADGAON" ? "Sent from Vadgaon" : null,
              input.note?.trim() || null,
            ].filter(Boolean).join(". ") || null,
          },
        });
        done.push(item.code);
      }
      return { codes: done, destination: dest!.label };
    }),
  );
}

// ---------------------------------------------------------------- returns

export type ReturnInput = { code: string; reason: string; condition: "good" | "damaged" | "short"; returnedCm?: number | null; note?: string | null };

export async function returnPiece(input: ReturnInput, userId: number) {
  if (!input.reason) fail("Choose why it came back");
  return withRetry(() =>
    tx(async (t) => {
      const item = await findItem(t, input.code);
      if (item.status !== "SENT") fail(`${item.code} was not sent out, so it can't come back (${statusWord(item.status)})`);
      let left = item.leftCm;
      let loss = 0;
      if (input.condition === "short") {
        const back = input.returnedCm ?? 0;
        if (!(back > 0)) fail("Enter how many meters came back");
        if (back >= item.leftCm) fail(`It went out with ${mtr(item.leftCm)}. Short means less came back`);
        loss = item.leftCm - back;
        left = back;
      }
      // A damaged piece is noted, then kept in a spot (like the open area) or a rack and sold or
      // cut again under its own code, the same as any other piece.
      const damaged = input.condition === "damaged";
      await t.item.update({
        where: { id: item.id },
        data: {
          status: "RETURNED", leftCm: left, lossCm: { increment: loss },
          destination: null, destRef: null, platform: null, sentAt: null,
        },
      });
      await t.event.create({
        data: {
          type: "RETURNED", itemId: item.id, cm: left, destination: item.destination, reference: item.destRef, userId, warning: damaged || loss > 0,
          note: [input.reason, input.condition === "good" ? "Good" : damaged ? "Damaged" : `Short by ${mtr(loss)}`, input.note?.trim()].filter(Boolean).join(". "),
        },
      });
      if (damaged) await t.event.create({ data: { type: "MARKED_DAMAGED", itemId: item.id, userId, warning: true, note: "Came back damaged. Can be racked, cut or sold again" } });
      return { code: item.code, condition: input.condition, leftCm: left, lossCm: loss };
    }),
  );
}

// ---------------------------------------------------------------- owner and supervisor fixes

export async function markDamaged(code: string, note: string, userId: number) {
  return tx(async (t) => {
    const item = await findItem(t, code);
    if (item.status === "DAMAGED") fail(`${item.code} is already marked damaged`);
    if (item.status === "FINISHED") fail(`${item.code} is used up`);
    await t.item.update({ where: { id: item.id }, data: { status: "DAMAGED" } });
    await t.event.create({ data: { type: "MARKED_DAMAGED", itemId: item.id, userId, warning: true, note: note || null } });
    return { code: item.code };
  });
}

/** Owner only: set the meters left after a re-measure. The old value stays in the event log. */
export async function correctMeters(code: string, newLeftCm: number, note: string, userId: number) {
  if (newLeftCm < 0) fail("Meters can't be below zero");
  if (!note.trim()) fail("Write why the meters changed");
  return tx(async (t) => {
    const item = await findItem(t, code);
    const diff = item.leftCm - newLeftCm;
    await t.item.update({
      where: { id: item.id },
      data: { leftCm: newLeftCm, lossCm: { increment: diff }, ...(newLeftCm === 0 && item.status !== "SENT" ? { status: "FINISHED", rackId: null } : {}) },
    });
    await t.event.create({
      data: { type: "CORRECTION", itemId: item.id, cm: newLeftCm, userId, warning: true, note: `${mtr(item.leftCm)} → ${mtr(newLeftCm)}. ${note.trim()}` },
    });
    return { code: item.code };
  });
}

/** Undo damaged after a check (supervisor): back to waiting for a rack. */
export async function clearDamaged(code: string, note: string, userId: number) {
  return tx(async (t) => {
    const item = await findItem(t, code);
    if (item.status !== "DAMAGED") fail(`${item.code} is not marked damaged`);
    await t.item.update({ where: { id: item.id }, data: { status: item.rackId ? "IN_RACK" : "RETURNED" } });
    await t.event.create({ data: { type: "CORRECTION", itemId: item.id, userId, note: `Damage cleared. ${note}`.trim() } });
    return { code: item.code };
  });
}

// ---------------------------------------------------------------- labels

/** Logs printed labels; the second and later labels for a code count as reprints. */
export async function logLabels(codes: string[], userId: number) {
  return tx(async (t) => {
    for (const raw of codes) {
      const p = parseScan(raw);
      if (p.type === "rack") {
        const rack = await t.rack.findUnique({ where: { code: p.code } });
        if (rack) await t.label.create({ data: { rackId: rack.id, userId, reprint: (await t.label.count({ where: { rackId: rack.id } })) > 0 } });
        continue;
      }
      if (p.type !== "item") continue;
      const item = await t.item.findUnique({ where: { code: p.code } });
      if (!item) continue;
      const reprint = (await t.label.count({ where: { itemId: item.id } })) > 0;
      await t.label.create({ data: { itemId: item.id, userId, reprint } });
      await t.event.create({ data: { type: reprint ? "LABEL_REPRINTED" : "LABEL_PRINTED", itemId: item.id, userId, warning: reprint } });
    }
  });
}

// ---------------------------------------------------------------- kundli

export type KundliNode = {
  code: string;
  kind: ItemKind;
  status: ItemStatus;
  usableCm: number;
  leftCm: number;
  rack: string | null;
  destination: string | null;
  children: KundliNode[];
};

/** The full history of one code. Mill numbers only when the caller is the owner. */
export async function kundli(raw: string, withMill: boolean) {
  const p = parseScan(raw);
  if (p.type !== "item") return null;
  const item = await prisma.item.findUnique({
    where: { code: p.code },
    include: {
      rack: true, parent: { select: { code: true, kind: true } }, createdBy: { select: { name: true } },
      inward: { include: { merchant: true } }, millRef: withMill,
    },
  });
  if (!item) return null;

  // The whole family: everything under the top-level roll.
  const top = p.top;
  const family = await prisma.item.findMany({
    where: { OR: [{ code: top }, { code: { startsWith: `${top}-` } }] },
    include: { rack: { select: { code: true } } },
    orderBy: { code: "asc" },
  });
  const byParent = new Map<number | null, typeof family>();
  for (const f of family) byParent.set(f.parentId, [...(byParent.get(f.parentId) ?? []), f]);
  const build = (f: (typeof family)[number]): KundliNode => ({
    code: f.code, kind: f.kind, status: f.status, usableCm: f.usableCm, leftCm: f.leftCm, rack: f.rack?.code ?? null,
    destination: f.destination, children: (byParent.get(f.id) ?? []).map(build),
  });
  const root = family.find((f) => f.code === top);
  const tree = root ? build(root) : null;

  const events = await prisma.event.findMany({
    where: { itemId: item.id },
    include: { user: { select: { name: true } }, fromRack: { select: { code: true } }, toRack: { select: { code: true } } },
    orderBy: { at: "desc" },
  });
  const labels = await prisma.label.count({ where: { itemId: item.id } });

  // Meter check: usable = left + what went into children + meters found short.
  const children = family.filter((f) => f.parentId === item.id);
  const inChildren = children.reduce((a, c) => a + c.usableCm, 0);
  const gap = item.usableCm - item.leftCm - inChildren - item.lossCm;
  const ancestors = family.filter((f) => item.code.startsWith(`${f.code}-`)).map((f) => f.code);

  // Birth details live on the top roll; children copy category and count.
  const rootFull = item.parentId && root
    ? await prisma.item.findUnique({ where: { id: root.id }, include: { inward: { include: { merchant: true } }, millRef: withMill } })
    : null;
  const birth = rootFull ?? item;

  return {
    item, tree, events, labels, ancestors, children: children.map((c) => c.code),
    inward: birth.inward, millRef: withMill ? (birth as { millRef?: unknown }).millRef ?? null : null,
    meterCheck: { usableCm: item.usableCm, leftCm: item.leftCm, inChildrenCm: inChildren, lossCm: item.lossCm, gapCm: gap },
  };
}

// ---------------------------------------------------------------- words

export function statusWord(s: ItemStatus) {
  return {
    RECEIVED: "received, not in a rack yet", IN_RACK: "in rack", OUT_OF_RACK: "out of rack", SENT: "sent out", AT_VADGAON: "at Vadgaon godown",
    RETURNED: "returned, waiting for a rack", DAMAGED: "damaged", FINISHED: "used up",
  }[s];
}
