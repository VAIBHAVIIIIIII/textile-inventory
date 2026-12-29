import { Prisma, type ItemKind, type ItemStatus } from "@prisma/client";
import { prisma, type Tx } from "../db";
import { childCode, MAX_CHILDREN, MAX_DEPTH, newTopCode, parseScan } from "../codes";
import { mtr } from "../meters";
import { getSettings, destLabel, type Settings } from "../settings";
import { translate, type Msg, type Params } from "../i18n";

/** A mistake staff can fix (shown to them in plain words). */
export class TrackError extends Error {
  constructor(public msg: Msg) {
    super(translate("en", msg.k, msg.p));
  }
}

export const fail = (k: string, p?: Params): never => {
  throw new TrackError({ k, p });
};

/** A result line: kept as a message to show in the reader's language, plus English for logs and tests. */
export const say = (k: string, p?: Params) => ({ msg: { k, p } as Msg, message: translate("en", k, p) });

type Db = Tx | typeof prisma;

export async function tx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 });
}

/** Retry once when two people scan the same piece at the same moment. */
export async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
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

/** Our own roll no. (typed by the owner, or the next number), so "1042" or "1042-01" finds the piece too. */
async function byRollNo(db: Db, raw: string) {
  const v = raw.trim().toUpperCase();
  if (!v || /^[RSK]/.test(v)) return null;
  return db.item.findUnique({ where: { rollNo: v }, include: itemWithRack });
}

export async function findItem(db: Db, raw: string) {
  const p = parseScan(raw);
  if (p.type !== "item") {
    const byNo = await byRollNo(db, raw);
    if (byNo) return byNo;
  }
  if (p.type === "typo") fail(p.message);
  if (p.type !== "item") fail("{code} is not a roll or piece code", { code: raw.trim() || "?" });
  const code = (p as { code: string }).code;
  const item = await db.item.findUnique({ where: { code }, include: itemWithRack });
  if (!item) fail("No roll or piece with code {code}", { code });
  return item!;
}

export async function findRack(db: Db, raw: string) {
  const p = parseScan(raw);
  if (p.type !== "rack") fail("{code} is not a rack code. Rack codes start with K-", { code: raw.trim() || "?" });
  const rack = await db.rack.findUnique({ where: { code: p.code } });
  if (!rack) fail("No rack with code {code}", { code: p.code });
  if (!rack!.active) fail("Rack {code} is switched off", { code: p.code });
  return rack!;
}


// ---------------------------------------------------------------- lookup

export type ScanResult =
  | { type: "rack"; code: string; id: number; godown: string; name: string | null; itemCount: number }
  | { type: "item"; code: string; rollNo: string | null; kind: ItemKind; status: ItemStatus; rack: string | null; leftCm: number; usableCm: number; category: string; destination: string | null; destLabel: string; delivery: string | null }
  | { type: "error"; message: string; msg: Msg };

export async function lookup(raw: string): Promise<ScanResult> {
  const p = parseScan(raw);
  if (p.type !== "item" && p.type !== "rack") {
    const byNo = await byRollNo(prisma, raw);
    if (byNo) return itemResult(byNo);
  }
  if (p.type === "typo") return { type: "error", ...say(p.message) };
  if (p.type === "unknown") return { type: "error", ...say("{code} is not one of our codes", { code: p.code || "?" }) };
  if (p.type === "rack") {
    const rack = await prisma.rack.findUnique({ where: { code: p.code }, include: { _count: { select: { items: true } } } });
    if (!rack) return { type: "error", ...say("No rack with code {code}", { code: p.code }) };
    return { type: "rack", code: rack.code, id: rack.id, godown: rack.godown, name: rack.name, itemCount: rack._count.items };
  }
  const item = await prisma.item.findUnique({ where: { code: p.code }, include: itemWithRack });
  if (!item) return { type: "error", ...say("No roll or piece with code {code}", { code: p.code }) };
  return itemResult(item);
}

async function itemResult(item: Prisma.ItemGetPayload<{ include: typeof itemWithRack }>): Promise<ScanResult> {
  return {
    type: "item", code: item.code, rollNo: item.rollNo, kind: item.kind, status: item.status, rack: item.rack?.code ?? null,
    leftCm: item.leftCm, usableCm: item.usableCm, category: item.category, destination: item.destination,
    destLabel: destLabel(await getSettings(), item.destination),
    delivery: item.deliveryId ? (await prisma.delivery.findUnique({ where: { id: item.deliveryId }, select: { deliveryNo: true } }))?.deliveryNo ?? null : null,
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
  ourRollNo?: string | null; // our own roll no.; empty = the next free number
  cloth?: "ROLL" | "SUITING"; // shirting (R codes) or suiting (S codes), roll by roll
};

export type InwardInput = {
  merchantId?: number | null;
  merchantName?: string | null;
  invoiceNo: string;
  inwardDate: Date;
  kind: "ROLL" | "SUITING"; // used for rows that don't say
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
    if (!s.categories.includes(r.category)) fail("Row {n}: choose a category", { n: i + 1 });
    if (!(r.millCm > 0)) fail("Row {n}: enter the meters", { n: i + 1 });
    if (r.count !== null && r.count !== undefined && (!Number.isInteger(r.count) || r.count < 0)) fail("Row {n}: count must be a whole number", { n: i + 1 });
  });
  // A sample or trim is cut like any other piece, on the Cut screen (the client, Dec 26).
  const typedNos = new Set<string>();
  input.rows.forEach((r, i) => {
    const no = r.ourRollNo?.trim().toUpperCase();
    if (!no) return;
    if (/^[RSK]/.test(no)) fail("Row {n}: our roll no. can't start with R, S or K, those are codes", { n: i + 1 });
    if (typedNos.has(no)) fail("Row {n}: roll no. {no} is listed twice", { n: i + 1, no });
    typedNos.add(no);
  });

  // The same mill roll entered twice is almost always a mistake.
  const seen = new Set<string>();
  for (const [i, r] of input.rows.entries()) {
    const key = [r.materialNo, r.rollNo, r.batchNo].map((x) => (x ?? "").trim().toUpperCase()).join("|");
    if (!r.rollNo?.trim()) continue;
    if (seen.has(key)) fail("Row {n}: mill roll {roll} is listed twice", { n: i + 1, roll: r.rollNo });
    seen.add(key);
  }

  return withRetry(() =>
    tx(async (t) => {
      let merchantId = input.merchantId ?? null;
      if (!merchantId) {
        const name = input.merchantName?.trim().replace(/\s+/g, " ");
        if (!name) fail("Type the merchant's name");
        // Typed by hand: "sharma textiles" finds "Sharma Textiles" instead of adding it twice.
        const found = await t.merchant.findFirst({ where: { name: { equals: name!, mode: "insensitive" } } });
        merchantId = (found ?? (await t.merchant.create({ data: { name: name! } }))).id;
      }
      const dupInvoice = await t.inward.findUnique({ where: { merchantId_invoiceNo: { merchantId, invoiceNo: input.invoiceNo.trim() } } });
      if (dupInvoice) fail("Invoice {inv} from this merchant is already entered", { inv: input.invoiceNo.trim() });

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
        if (dup) fail("Mill roll {roll} was already entered as {code}", { roll: r.rollNo, code: dup.item.code });
      }

      const inward = await t.inward.create({
        data: { merchantId, invoiceNo: input.invoiceNo.trim(), inwardDate: input.inwardDate, note: input.note || null, createdById: userId },
      });
      if (typedNos.size) {
        const used = await t.item.findMany({ where: { rollNo: { in: [...typedNos] } }, select: { rollNo: true, code: true } });
        if (used.length) fail("Roll no. {no} is already used by {code}", { no: used[0].rollNo!, code: used[0].code });
      }
      // Empty roll nos. follow on from the highest number, typed ones in this delivery included.
      let next = Math.max(await nextRollNo(t), ...[...typedNos].filter((x) => /^\d{1,9}$/.test(x)).map((x) => Number(x) + 1));
      const taken = new Set<string>();
      const codes: string[] = [];
      for (const r of input.rows) {
        const kind = r.cloth ?? input.kind;
        const code = await uniqueTopCode(t, kind === "SUITING" ? "S" : "R", taken);
        let rollNo = r.ourRollNo?.trim().toUpperCase() || null;
        if (!rollNo) {
          while (typedNos.has(String(next))) next++;
          rollNo = String(next++);
        }
        const trim = 0;
        const usable = r.millCm - trim;
        const item = await t.item.create({
          data: {
            code, rollNo, kind, inwardId: inward.id, category: r.category, count: r.count ?? null,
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
          data: { type: "INWARD", itemId: item.id, cm: usable, userId, note: `Roll no. ${rollNo}` },
        });
        codes.push(code);
      }
      return { inwardId: inward.id, codes };
    }),
  );
}

/** The next free whole-number roll no.: one more than the highest number used so far. */
export async function nextRollNo(db: Db = prisma): Promise<number> {
  const rows = await db.$queryRaw<{ max: number | null }[]>`SELECT MAX(CAST("rollNo" AS INTEGER)) AS max FROM "Item" WHERE "rollNo" ~ '^[0-9]{1,9}$'`;
  return (rows[0]?.max ?? 0) + 1;
}

/** Roll, lump or book fold: asked at every cut and every storing. Suiting stays suiting. */
export const FORMS = ["ROLL", "TAGA", "THAAN"] as const;
export type Form = (typeof FORMS)[number];
async function setForm(t: Tx, item: { id: number; kind: ItemKind }, form: Form | null | undefined, userId: number) {
  if (!form || form === item.kind || item.kind === "SUITING" || !FORMS.includes(form)) return;
  await t.item.update({ where: { id: item.id }, data: { kind: form } });
  await t.event.create({ data: { type: "FORM_CHANGED", itemId: item.id, userId, note: `${translate("en", `k_${item.kind}`)} → ${translate("en", `k_${form}`)}` } });
}

// ---------------------------------------------------------------- put-away and moves

/** The post-cut handling screen acts on a known piece, but a second operator may change it
 * before confirmation. Match the displayed stock state within the mutation transaction. */
export type DispositionExpectation = { status: ItemStatus; leftCm: number; destination: string | null };
export function checkDisposition(item: { code: string; status: ItemStatus; leftCm: number; destination: string | null; rackId: number | null; deliveryId: number | null }, expected?: DispositionExpectation) {
  if (!expected) return;
  if (item.rackId !== null || item.deliveryId !== null || item.status !== expected.status || item.leftCm !== expected.leftCm || item.destination !== expected.destination) {
    fail("{code} changed since the cut. Refresh its status before selecting another action.", { code: item.code });
  }
}

export type PutAwayResult = { ok: true; code: string; rack: string; moved: string | null; already: boolean; message: string; msg: Msg };

/** Put-away: rack first, then the roll. A roll already in another rack is moved. */
export async function putAway(rackRaw: string, itemRaw: string, userId: number, form?: Form | null, requireOut = false, expected?: DispositionExpectation): Promise<PutAwayResult> {
  return withRetry(() =>
    tx(async (t) => {
      const s = await getSettings();
      const isStore = (k: string | null) => !!s.destinations.find((d) => d.key === k)?.store;
      const rack = await findRack(t, rackRaw);
      const item = await findItem(t, itemRaw);
      checkDisposition(item, expected);
      if (requireOut && item.rackId !== null) fail("{code} is already in a location. Use Take out first.", { code: item.code });
      if (item.status === "FINISHED") fail("{code} is used up. Nothing is left on it", { code: item.code });
      // Older data marked warehouse pieces as sent; they can come back to a location too.
      if (item.status === "SENT" && !isStore(item.destination)) {
        fail("{code} was sent out ({dest}). Scan it on Return first", { code: item.code, dest: destLabel(s, item.destination) });
      }
      if (item.rackId === rack.id) {
        await setForm(t, item, form, userId);
        return { ok: true as const, code: item.code, rack: rack.code, moved: null, already: true, ...say("{code} is already in {rack}", { code: item.code, rack: rack.code }) };
      }
      const from = item.rack?.code ?? null;
      const fromStore = item.status === "AT_VADGAON" || (item.status === "SENT" && isStore(item.destination));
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
          note: fromStore ? `Back from ${destLabel(s, item.destination ?? "vadgaon")}` : item.status === "RETURNED" ? "Back after return" : null,
        },
      });
      await setForm(t, item, form, userId);
      return {
        ok: true as const, code: item.code, rack: rack.code, moved: wasInRack ? from : null,
        already: false,
        ...(wasInRack ? say("{code} moved from {from} to {rack}", { code: item.code, from, rack: rack.code }) : say("{code} placed in {rack}", { code: item.code, rack: rack.code })),
      };
    }),
  );
}

// ---------------------------------------------------------------- take-out

export type TakeOutResult =
  | { ok: true; code: string; rack: string; message: string; msg: Msg; warning?: boolean }
  | { ok: false; mismatch: true; code: string; listed: string | null; scanned: string; message: string; msg: Msg };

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
        fail("{code} is not in a rack right now ({status})", { code: item.code, status: `@st_${item.status}` });
      }
      if (item.rackId === rack.id) {
        await t.item.update({ where: { id: item.id }, data: { status: item.status === "DAMAGED" ? "DAMAGED" : "OUT_OF_RACK", rackId: null } });
        await t.event.create({ data: { type: "TAKEN_OUT", itemId: item.id, fromRackId: rack.id, userId } });
        return { ok: true as const, code: item.code, rack: rack.code, ...say("{code} taken out of {rack}", { code: item.code, rack: rack.code }) };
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
          ...say("{code} is listed in {listed}, you scanned {rack}", { code: item.code, listed, rack: rack.code }),
        };
      }
      if (resolution === "look_again") {
        return { ok: true as const, code: item.code, rack: listed ?? "", ...say("{code} stays listed in {listed}. Put it back and look again", { code: item.code, listed }), warning: true };
      }
      await t.item.update({ where: { id: item.id }, data: { status: item.status === "DAMAGED" ? "DAMAGED" : "OUT_OF_RACK", rackId: null } });
      await t.event.create({
        data: { type: "TAKEN_OUT", itemId: item.id, fromRackId: rack.id, warning: true, userId, note: `Found in ${rack.code}, was listed in ${listed}` },
      });
      return { ok: true as const, code: item.code, rack: rack.code, ...say("{code} taken out of {rack} (was listed in {listed})", { code: item.code, rack: rack.code, listed }), warning: true };
    }),
  );
}

// ---------------------------------------------------------------- cutting

export type CutInput = { parentCode: string; kind: "ROLL" | "TAGA" | "THAAN" | "CUT"; cm: number; destination?: string | null; leftForm?: Form | null; requireOut?: boolean };

/** A new child piece: takes the parent's code plus a two-digit number, and the meters off the parent. */
export async function cut(input: CutInput, userId: number) {
  if (!(input.cm > 0)) fail("Enter how many meters you are cutting");
  return withRetry(() =>
    tx(async (t) => {
      const parent = await findItem(t, input.parentCode);
      if (input.requireOut && parent.rackId !== null) fail("{code} is already in a location. Use Take out first.", { code: parent.code });
      if (input.requireOut && parent.deliveryId !== null) fail("Remove {code} from its delivery before cutting.", { code: parent.code });
      if (parent.status === "SENT") fail("{code} was sent out. It can't be cut", { code: parent.code });
      if (parent.status === "FINISHED" || parent.leftCm <= 0) fail("{code} is used up. Nothing is left to cut", { code: parent.code });
      if (parent.status === "DAMAGED") fail("{code} is on hold as damaged. Ask the supervisor first", { code: parent.code });
      if (parent.depth >= MAX_DEPTH) fail("{code} has already been cut {n} times from its roll. It can't be split further", { code: parent.code, n: MAX_DEPTH });
      if (parent.nextChildNo > MAX_CHILDREN) fail("{code} already has {n} pieces", { code: parent.code, n: MAX_CHILDREN });
      if (input.cm > parent.leftCm) fail("Only {left} is left on {code}. You entered {m}", { left: mtr(parent.leftCm), code: parent.code, m: mtr(input.cm) });

      if (!["ROLL", "TAGA", "THAAN", "CUT"].includes(input.kind)) fail("Choose what you are cutting");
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
          code, kind: parent.kind === "SUITING" && input.kind !== "CUT" ? "SUITING" : input.kind,
          rollNo: parent.rollNo ? `${parent.rollNo}${code.slice(parent.code.length)}` : null,
          parentId: parent.id, depth: parent.depth + 1, category: parent.category, count: parent.count,
          construction: parent.construction, finish: parent.finish, remark: parent.remark,
          usableCm: input.cm, leftCm: input.cm,
          // A piece cut at a warehouse stays there until it is sent on or brought back.
          status: parent.status === "AT_VADGAON" ? "AT_VADGAON" : "OUT_OF_RACK",
          destination: parent.status === "AT_VADGAON" ? parent.destination ?? "vadgaon" : input.destination || null, createdById: userId,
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
      if (!finished) await setForm(t, parent, input.leftForm, userId);
      return { code, rollNo: child.rollNo, kind: child.kind, parent: parent.code, leftCm: left, finished, parentInRack: !finished && parent.status === "IN_RACK" ? parent.rack?.code ?? null : null };
    }),
  );
}

// ---------------------------------------------------------------- sending

export type SendInput = { codes: string[]; destination: string; reference?: string | null; platform?: string | null; note?: string | null; expected?: DispositionExpectation };

export async function send(input: SendInput, userId: number) {
  const s = await getSettings();
  const dest = s.destinations.find((d) => d.key === input.destination);
  if (!dest) fail("Choose where it is going");
  if (!input.codes.length) fail("Scan at least one piece");
  if (input.expected && input.codes.length !== 1) fail("Handle one cut result at a time.");
  if (dest!.refRequired && !input.reference?.trim()) fail("Fill in: {what}", { what: `@${dest!.refLabel}` });
  if (dest!.key === "online" && !input.platform) fail("Choose Meesho, Amazon or Flipkart");
  if (dest!.key === "dispatch" && s.dispatchTypes.length && !input.platform) fail("Choose the dispatch type");
  // Online keeps the site, dispatch keeps the dispatch type, in the same field.
  const subType = dest!.key === "online" || dest!.key === "dispatch" ? input.platform?.trim() || null : null;
  const toStore = !!dest!.store;
  return withRetry(() =>
    tx(async (t) => {
      const done: string[] = [];
      for (const raw of input.codes) {
        const item = await findItem(t, raw);
        checkDisposition(item, input.expected);
        if (item.status === "SENT") fail("{code} was already sent ({dest})", { code: item.code, dest: destLabel(s, item.destination) });
        if (toStore && item.status === "AT_VADGAON" && (item.destination ?? "vadgaon") === dest!.key) fail("{code} is already at {dest}", { code: item.code, dest: dest!.label });
        if (item.status === "FINISHED") fail("{code} is used up", { code: item.code });
        if (item.status === "DAMAGED") fail("{code} is marked damaged", { code: item.code });
        if (item.kind === "SUITING" && !dest!.suiting) fail("Suiting can't go to {dest}", { dest: `@${dest!.label}` });
        await t.item.update({
          where: { id: item.id },
          data: {
            // A warehouse with no racks (like Vadgaon): pieces there are still stock.
            status: toStore ? "AT_VADGAON" : "SENT", destination: dest!.key, destRef: input.reference?.trim() || null,
            platform: subType, sentAt: new Date(), rackId: null,
          },
        });
        await t.event.create({
          data: {
            type: "SENT", itemId: item.id, cm: item.leftCm, destination: dest!.key, fromRackId: item.rackId, userId,
            reference: [subType, input.reference?.trim()].filter(Boolean).join(" · ") || null,
            note: [
              item.rackId ? `Taken straight from ${item.rack?.code}` : null,
              item.status === "AT_VADGAON" ? `Sent from ${destLabel(s, item.destination ?? "vadgaon")}` : null,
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

export type ReturnInput = {
  code: string; reason: string; condition: "good" | "damaged" | "short"; returnedCm?: number | null; note?: string | null;
  /** Where it goes now: a location code (open area by default), or "discard". */
  placeTo?: string | null;
};

export async function returnPiece(input: ReturnInput, userId: number) {
  if (!input.reason) fail("Choose why it came back");
  return withRetry(() =>
    tx(async (t) => {
      const item = await findItem(t, input.code);
      if (item.status !== "SENT") fail("{code} was not sent out, so it can't come back ({status})", { code: item.code, status: `@st_${item.status}` });
      let left = item.leftCm;
      let loss = 0;
      if (input.condition === "short") {
        const back = input.returnedCm ?? 0;
        if (!(back > 0)) fail("Enter how many meters came back");
        if (back >= item.leftCm) fail("It went out with {m}. Short means less came back", { m: mtr(item.leftCm) });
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
      // The person returning it chooses where it goes: a location (the open area by default) or Discard.
      let placed: string | null = null;
      const to = input.placeTo?.trim();
      if (to === "discard") {
        await t.item.update({ where: { id: item.id }, data: { status: "SENT", destination: "discard", destRef: input.reason, sentAt: new Date(), rackId: null } });
        await t.event.create({ data: { type: "SENT", itemId: item.id, destination: "discard", reference: input.reason, userId, note: "Discarded after return" } });
        placed = "discard";
      } else if (to) {
        const rack = await findRack(t, to);
        await t.item.update({ where: { id: item.id }, data: { status: damaged ? "DAMAGED" : "IN_RACK", rackId: rack.id } });
        await t.event.create({ data: { type: "PUT_AWAY", itemId: item.id, toRackId: rack.id, userId, note: "Back after return" } });
        placed = rack.code;
      }
      return { code: item.code, condition: input.condition, leftCm: left, lossCm: loss, placed };
    }),
  );
}

// ---------------------------------------------------------------- owner and supervisor fixes

export async function markDamaged(code: string, note: string, userId: number) {
  return tx(async (t) => {
    const item = await findItem(t, code);
    if (item.status === "DAMAGED") fail("{code} is already marked damaged", { code: item.code });
    if (item.status === "FINISHED") fail("{code} is used up", { code: item.code });
    await t.item.update({ where: { id: item.id }, data: { status: "DAMAGED" } });
    await t.event.create({ data: { type: "MARKED_DAMAGED", itemId: item.id, userId, warning: true, note: note || null } });
    return { code: item.code };
  });
}

/**
 * Owner or supervisor: set the meters left after a re-measure, even after pieces were cut.
 * The difference (more or short) is kept on the event, for the merchant report.
 */
export async function correctMeters(code: string, newLeftCm: number, note: string, userId: number) {
  if (newLeftCm < 0) fail("Meters can't be below zero");
  if (!note.trim()) fail("Write why the meters changed");
  return tx(async (t) => {
    const item = await findItem(t, code);
    const diff = item.leftCm - newLeftCm;
    if (diff === 0) fail("{code} already has {m}", { code: item.code, m: mtr(newLeftCm) });
    await t.item.update({
      where: { id: item.id },
      data: { leftCm: newLeftCm, lossCm: { increment: diff }, ...(newLeftCm === 0 && item.status !== "SENT" ? { status: "FINISHED", rackId: null } : {}) },
    });
    await t.event.create({
      data: { type: "CORRECTION", itemId: item.id, cm: newLeftCm, deltaCm: -diff, userId, warning: true, note: `${mtr(item.leftCm)} → ${mtr(newLeftCm)}. ${note.trim()}` },
    });
    return { code: item.code };
  });
}

/** Undo damaged after a check (supervisor): back to waiting for a rack. */
export async function clearDamaged(code: string, note: string, userId: number) {
  return tx(async (t) => {
    const item = await findItem(t, code);
    if (item.status !== "DAMAGED") fail("{code} is not marked damaged", { code: item.code });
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
    RECEIVED: "no location yet", IN_RACK: "in location", OUT_OF_RACK: "out of location", SENT: "sent out", AT_VADGAON: "at a warehouse",
    RETURNED: "rebook (came back)", DAMAGED: "damaged", FINISHED: "finished",
  }[s];
}
