"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { readGrid } from "@/lib/purchases/grid";
import { parsePackingList } from "@/lib/purchases/packingList";
import { parseTemplate } from "@/lib/purchases/template";
import { createInward, TrackError, type InwardInput } from "@/lib/services/tracking";
import { run } from "./result";

export type InwardForm = Omit<InwardInput, "inwardDate"> & { inwardDate: string };

export async function createInwardAction(input: InwardForm) {
  const u = await requireUser();
  const r = await run(() =>
    createInward({ ...input, inwardDate: input.inwardDate ? new Date(`${input.inwardDate}T12:00:00+05:30`) : new Date() }, u.uid),
  );
  revalidatePath("/inward");
  return r;
}

export type PackingPreview = {
  docs: {
    merchantName: string | null;
    merchantId: number | null;
    invoiceNo: string;
    date: string | null;
    warnings: string[];
    rows: { materialNo: string; rollNo: string; batchNo: string; meters: string; remark: string; category?: string; count?: string; ourRollNo?: string; cloth?: "ROLL" | "SUITING"; construction?: string; finish?: string }[];
  }[];
  warnings: string[];
};

/** Read a mill packing list (XLS, XLSX or CSV) into rows for the inward screen. Nothing is saved here. */
export async function readPackingListAction(form: FormData) {
  await requireUser();
  return run<PackingPreview>(async () => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new TrackError({ k: "Choose the packing list file" });
    if (file.size > 8 * 1024 * 1024) throw new TrackError({ k: "This file is too big (8 MB at most)" });
    const grid = await readGrid(file.name, Buffer.from(await file.arrayBuffer()));
    // Our own Excel template first, then the mill's packing list layouts.
    const own = parseTemplate(grid);
    if (own) {
      const docs = [];
      for (const d of own) {
        const merchantId = d.merchantName ? (await prisma.merchant.findFirst({ where: { name: { equals: d.merchantName, mode: "insensitive" } } }))?.id ?? null : null;
        docs.push({ merchantName: d.merchantName, merchantId, invoiceNo: d.invoiceNo, date: d.date, warnings: d.warnings, rows: d.rows });
      }
      return { docs, warnings: docs.length ? [] : ["No rolls found in this file"] };
    }
    const list = parsePackingList(grid);
    const docs = [];
    for (const d of list.docs) {
      let merchantId: number | null = null;
      if (d.supplierGstin) merchantId = (await prisma.merchant.findFirst({ where: { gstin: d.supplierGstin } }))?.id ?? null;
      if (!merchantId && d.supplierName) merchantId = (await prisma.merchant.findFirst({ where: { name: { equals: d.supplierName, mode: "insensitive" } } }))?.id ?? null;
      docs.push({
        merchantName: d.supplierName, merchantId, invoiceNo: d.invoiceNo, date: d.date, warnings: d.warnings,
        rows: d.rolls.map((r) => ({
          materialNo: r.designRef, rollNo: r.rollNo, batchNo: r.lotNo ?? "", meters: String(r.meters),
          remark: [r.grade ? `Grade ${r.grade}` : null, r.pieces].filter(Boolean).join(", "),
        })),
      });
    }
    return { docs, warnings: list.warnings };
  });
}
