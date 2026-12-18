import { z } from "zod";
import { prisma } from "../db";
import { r2 } from "../decimal";
import { stateFromGstin, GSTIN_RE } from "../gst";
import { createPurchaseTx, type LineInput, type RollInput } from "./invoices";
import { StockError } from "./stock";

/** What the packing list screen sends back once the owner has checked the preview. */
const rollSchema = z.object({
  designRef: z.string().min(1),
  lotNo: z.string().nullable(),
  rollNo: z.string().min(1),
  meters: z.number().positive(),
  grade: z.string().nullable(),
  netWtKg: z.number().nullable(),
  grossWtKg: z.number().nullable(),
  pieces: z.string().nullable(),
});

export const packingCommitSchema = z.object({
  fileName: z.string().default("packing list"),
  supplier: z.union([
    z.object({ partyId: z.number().int().positive() }),
    z.object({ create: z.object({ name: z.string().min(1), gstin: z.string().nullable(), state: z.string().nullable() }) }),
  ]),
  designs: z.array(z.object({
    designRef: z.string().min(1),
    articleId: z.number().int().positive().nullable(),
    create: z.object({
      name: z.string().min(1),
      materialTypeId: z.number().int().positive(),
      saleRatePerM: z.number().nonnegative(),
      blend: z.string().nullable(),
    }).nullable(),
  })),
  docs: z.array(z.object({
    invoiceNo: z.string().min(1),
    date: z.string().nullable(),
    orderNo: z.string().nullable(),
    include: z.boolean(),
    // One row per design, or per design and grade when grades are priced differently.
    // A row with grade null covers every grade of the design that has no row of its own.
    rows: z.array(z.object({
      designRef: z.string(), grade: z.string().nullish(), ratePerM: z.number().nonnegative(), rackId: z.number().int().positive(),
    })),
    rolls: z.array(rollSchema),
  })),
});

export type PackingCommit = z.infer<typeof packingCommitSchema>;
export type DocResult = { invoiceNo: string; status: "created" | "skipped" | "error"; message: string; invoiceId?: number };

/**
 * Turn checked packing list bills into purchases. Each bill is its own transaction, so a
 * bill that is already entered (or fails) does not stop the others, and running the same
 * file again only adds what is missing.
 */
export async function commitPackingList(input: PackingCommit, userId: number | null): Promise<{ supplierId: number; results: DocResult[] }> {
  // 1. Supplier: an existing party, or a new one named from the list's letterhead.
  let supplierId: number;
  if ("partyId" in input.supplier) {
    supplierId = input.supplier.partyId;
    const p = await prisma.party.findUnique({ where: { id: supplierId } });
    if (!p) throw new StockError("That supplier no longer exists");
  } else {
    const c = input.supplier.create;
    const gstin = c.gstin?.trim().toUpperCase() || null;
    if (gstin && !GSTIN_RE.test(gstin)) throw new StockError("The supplier's GSTIN doesn't look right");
    const found = gstin ? await prisma.party.findFirst({ where: { gstin } }) : null;
    supplierId = found?.id ?? (await prisma.party.create({
      data: { name: c.name.trim(), type: "SUPPLIER", gstin, state: c.state || stateFromGstin(gstin) },
    })).id;
  }

  // 2. Articles: every design on the included bills must point at an article.
  const used = new Set(input.docs.filter((d) => d.include).flatMap((d) => d.rolls.map((r) => r.designRef)));
  const articleFor = new Map<string, number>();
  for (const d of input.designs) {
    if (!used.has(d.designRef)) continue;
    if (d.articleId) { articleFor.set(d.designRef, d.articleId); continue; }
    if (!d.create) throw new StockError(`Pick or add an article for design ${d.designRef}`);
    const existing = await prisma.article.findFirst({
      where: { OR: [{ articleNo: { equals: d.designRef, mode: "insensitive" } }, { supplierCode: { equals: d.designRef, mode: "insensitive" } }] },
    });
    const a = existing ?? await prisma.article.create({
      data: {
        articleNo: d.designRef, supplierCode: d.designRef, name: d.create.name.trim(), materialTypeId: d.create.materialTypeId,
        ratePerM: r2(d.create.saleRatePerM), blend: d.create.blend || null,
      },
    });
    articleFor.set(d.designRef, a.id);
  }
  for (const ref of used) if (!articleFor.has(ref)) throw new StockError(`Pick or add an article for design ${ref}`);

  // 3. One purchase per bill: a line per design and lot, and every roll.
  const results: DocResult[] = [];
  for (const doc of input.docs) {
    if (!doc.include) { results.push({ invoiceNo: doc.invoiceNo, status: "skipped", message: "Left out" }); continue; }
    try {
      const rowFor = new Map(doc.rows.map((r) => [`${r.designRef}|${r.grade?.trim() ?? ""}`, r]));
      const lines = new Map<string, LineInput & { meters: number }>();
      const rolls: RollInput[] = [];
      for (const roll of doc.rolls) {
        const grade = roll.grade?.trim() || null;
        const row = (grade && rowFor.get(`${roll.designRef}|${grade}`)) || rowFor.get(`${roll.designRef}|`);
        const label = grade ? `design ${roll.designRef}, grade ${grade}` : `design ${roll.designRef}`;
        if (!row) throw new StockError(`${label[0].toUpperCase()}${label.slice(1)} has no rate or rack`);
        if (!(row.ratePerM > 0)) throw new StockError(`Enter the rate for ${label}`);
        const articleId = articleFor.get(roll.designRef)!;
        // Lines keep the grade only when it was priced on its own row, so the bill reads like the mill's.
        const lineGrade = row.grade?.trim() || null;
        const key = `${articleId}|${row.rackId}|${roll.lotNo ?? ""}|${lineGrade ?? ""}|${row.ratePerM}`;
        const line = lines.get(key) ?? { articleId, rackId: row.rackId, lotNo: roll.lotNo, grade: lineGrade, ratePerM: row.ratePerM, meters: 0 };
        line.meters = Math.round((line.meters + roll.meters) * 100) / 100;
        lines.set(key, line);
        rolls.push({ ...roll, articleId, rackId: row.rackId });
      }
      const date = doc.date ? new Date(`${doc.date}T12:00:00+05:30`) : new Date();
      const inv = await prisma.$transaction((tx) => createPurchaseTx(tx, {
        partyId: supplierId, supplierInvoiceNo: doc.invoiceNo, date, poNo: doc.orderNo,
        lines: [...lines.values()], rolls, userId, notes: `From packing list ${input.fileName}`,
      }));
      results.push({ invoiceNo: doc.invoiceNo, status: "created", message: `${rolls.length} ${rolls.length === 1 ? "roll" : "rolls"}`, invoiceId: inv.id });
    } catch (e) {
      const msg = e instanceof StockError ? e.message : "Couldn't save this bill";
      if (!(e instanceof StockError)) console.error(e);
      const already = msg.includes("already entered");
      results.push({ invoiceNo: doc.invoiceNo, status: already ? "skipped" : "error", message: msg });
    }
  }
  return { supplierId, results };
}
