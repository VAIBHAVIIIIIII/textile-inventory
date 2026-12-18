import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { num } from "@/lib/decimal";
import { stateFromGstin } from "@/lib/gst";
import { readGrid } from "@/lib/purchases/grid";
import { parsePackingList, groupByDesign } from "@/lib/purchases/packingList";
import { commitPackingList, packingCommitSchema } from "@/lib/services/packing";
import { StockError } from "@/lib/services/stock";

export const runtime = "nodejs";
const MAX_BYTES = 10 * 1024 * 1024;

export async function POST(req: Request) {
  const user = await getSession();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // Commit: the checked preview comes back as JSON.
  if ((req.headers.get("content-type") ?? "").includes("application/json")) {
    const parsed = packingCommitSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Some details are missing. Check each design has an article, rate and rack." }, { status: 400 });
    try {
      return NextResponse.json(await commitPackingList(parsed.data, user.uid));
    } catch (e) {
      if (e instanceof StockError) return NextResponse.json({ error: e.message }, { status: 400 });
      console.error(e);
      return NextResponse.json({ error: "Couldn't save the purchases" }, { status: 500 });
    }
  }

  // Preview: read the file and match it against suppliers and articles.
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose a packing list file" }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "That file is over 10 MB" }, { status: 400 });
  let list;
  try {
    list = parsePackingList(await readGrid(file.name, Buffer.from(await file.arrayBuffer())));
  } catch (e) {
    return NextResponse.json({ error: `Couldn't read this file: ${(e as Error).message}` }, { status: 400 });
  }
  if (!list.docs.length) return NextResponse.json({ error: list.warnings[0] ?? "No bills found in this file" }, { status: 400 });

  const head = list.docs.find((d) => d.supplierGstin || d.supplierName) ?? list.docs[0];
  const supplier =
    (head.supplierGstin && (await prisma.party.findFirst({ where: { gstin: head.supplierGstin } }))) ||
    (head.supplierName && (await prisma.party.findFirst({ where: { name: { equals: head.supplierName, mode: "insensitive" } } }))) ||
    null;

  const refs = [...new Set(list.docs.flatMap((d) => d.rolls.map((r) => r.designRef)))];
  const articles = await prisma.article.findMany({
    where: { OR: [{ articleNo: { in: refs, mode: "insensitive" } }, { supplierCode: { in: refs, mode: "insensitive" } }] },
  });
  const findArticle = (ref: string) =>
    articles.find((a) => a.supplierCode?.toLowerCase() === ref.toLowerCase()) ??
    articles.find((a) => a.articleNo.toLowerCase() === ref.toLowerCase());

  const entered = supplier
    ? (await prisma.invoice.findMany({
        where: { kind: "PURCHASE", partyId: supplier.id, invoiceNo: { in: list.docs.flatMap((d) => [d.invoiceNo, `${d.invoiceNo} (${supplier.id})`]) } },
        select: { invoiceNo: true },
      })).map((i) => i.invoiceNo.replace(/ \(\d+\)$/, ""))
    : [];

  const all = list.docs.flatMap((d) => d.rolls);
  const designs = groupByDesign(all).map((g) => {
    const a = findArticle(g.designRef);
    return {
      designRef: g.designRef, meters: g.meters, rolls: g.rolls.length,
      articleId: a?.id ?? null, articleLabel: a ? `${a.articleNo} · ${a.name}` : null,
      purchaseRate: a ? num(a.purchaseRatePerM ?? 0) || null : null,
    };
  });

  return NextResponse.json({
    fileName: file.name,
    docs: list.docs.map((d) => ({ ...d, alreadyEntered: entered.includes(d.invoiceNo), designs: groupByDesign(d.rolls).map((g) => ({ designRef: g.designRef, meters: g.meters, rolls: g.rolls.length, lots: g.lots, grades: [...new Set(g.rolls.map((r) => r.grade).filter(Boolean))] })) })),
    designs,
    supplier: supplier ? { partyId: supplier.id, name: supplier.name } : null,
    supplierGuess: { name: head.supplierName ?? "", gstin: head.supplierGstin, state: stateFromGstin(head.supplierGstin) },
    warnings: list.warnings,
  });
}
