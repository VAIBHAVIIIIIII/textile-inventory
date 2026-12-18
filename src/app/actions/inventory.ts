"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner, requireUser } from "@/lib/auth";
import { str, optStr, int, fail, done } from "@/lib/form";
import { adjustStock, transferStock, recordMovement, StockError } from "@/lib/services/stock";
import { d } from "@/lib/decimal";

async function materialId(form: FormData) {
  const name = str(form, "material");
  if (!name) throw new StockError("Enter the type of material");
  const clean = name.charAt(0).toUpperCase() + name.slice(1);
  const m = await prisma.materialType.upsert({ where: { name: clean }, create: { name: clean }, update: {} });
  return m.id;
}

export async function saveArticle(form: FormData) {
  const user = await requireUser();
  const id = int(form, "id");
  const back = id ? `/articles/${id}/edit` : "/articles/new";
  let savedId = id;
  try {
    const articleNo = str(form, "articleNo").toUpperCase();
    if (!articleNo) throw new StockError("Enter the article number");
    if (!str(form, "name")) throw new StockError("Enter the article name");
    const data = {
      articleNo, name: str(form, "name"), materialTypeId: await materialId(form), colour: optStr(form, "colour"),
      widthIn: str(form, "widthIn") ? d(str(form, "widthIn")) : null, ratePerM: d(str(form, "ratePerM")),
      purchaseRatePerM: str(form, "purchaseRatePerM") ? d(str(form, "purchaseRatePerM")) : null,
      hsnCode: str(form, "hsnCode") || "5208", gstRate: d(str(form, "gstRate") || "5"), minStockM: d(str(form, "minStockM") || "0"),
      notes: optStr(form, "notes"), supplierCode: optStr(form, "supplierCode")?.toUpperCase() ?? null, blend: optStr(form, "blend"),
    };
    if (id) await prisma.article.update({ where: { id }, data });
    else {
      const a = await prisma.article.create({ data });
      savedId = a.id;
      const opening = d(str(form, "openingMeters"));
      const rackId = int(form, "openingRackId");
      if (opening.gt(0) && rackId) {
        await recordMovement(prisma, { articleId: a.id, rackId, meters: opening, type: "OPENING", note: "Opening stock", userId: user.uid });
      }
    }
  } catch (e) { fail(back, e); }
  revalidatePath("/articles");
  done(`/articles/${savedId}`, id ? "Article updated" : "Article added");
}

export async function saveRack(form: FormData) {
  await requireUser();
  const id = int(form, "id");
  try {
    const rackNo = str(form, "rackNo").toUpperCase();
    if (!rackNo) throw new StockError("Enter the rack number");
    const data = { rackNo, location: optStr(form, "location"), capacityM: str(form, "capacityM") ? d(str(form, "capacityM")) : null };
    if (id) await prisma.rack.update({ where: { id }, data });
    else await prisma.rack.create({ data });
  } catch (e) { fail(id ? `/racks/${id}` : "/racks", e); }
  revalidatePath("/racks");
  done(id ? `/racks/${id}` : "/racks", id ? "Rack updated" : "Rack added");
}

export async function transferAction(form: FormData) {
  const user = await requireUser();
  const back = str(form, "back") || "/racks";
  try {
    await transferStock({
      articleId: Number(str(form, "articleId")), fromRackId: Number(str(form, "fromRackId")), toRackId: Number(str(form, "toRackId")),
      meters: str(form, "meters"), lotNo: optStr(form, "lotNo"), note: optStr(form, "note"), userId: user.uid,
    });
  } catch (e) { fail(back, e); }
  revalidatePath("/racks");
  done(back, "Stock moved");
}

export async function adjustAction(form: FormData) {
  const user = await requireOwner();
  const back = str(form, "back") || "/articles";
  try {
    const kind = str(form, "kind");
    await adjustStock({
      articleId: Number(str(form, "articleId")), rackId: Number(str(form, "rackId")), meters: str(form, "meters"),
      type: kind === "DAMAGE" ? "DAMAGE" : "ADJUSTMENT", note: optStr(form, "note"), lotNo: optStr(form, "lotNo"), userId: user.uid,
    });
  } catch (e) { fail(back, e); }
  done(back, "Stock corrected");
}

export async function toggleArticle(form: FormData) {
  await requireOwner();
  const id = Number(str(form, "id"));
  const a = await prisma.article.findUniqueOrThrow({ where: { id } });
  await prisma.article.update({ where: { id }, data: { active: !a.active } });
  done(`/articles/${id}`, a.active ? "Article hidden from new bills" : "Article active again");
}
