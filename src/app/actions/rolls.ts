"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { str, int, fail, done } from "@/lib/form";
import { metersOnRack, recordMovement, StockError } from "@/lib/services/stock";

const backTo = (form: FormData) => {
  const b = str(form, "back");
  return b.startsWith("/") && !b.startsWith("//") ? b : "/rolls";
};

/** Mark a roll as cut into, used up, or back to a full roll. Stock meters come from sales, not from this. */
export async function setRollStatus(form: FormData) {
  await requireUser();
  const back = backTo(form);
  try {
    const id = int(form, "id");
    const status = str(form, "status");
    if (!id || !["IN_STOCK", "CUT", "FINISHED"].includes(status)) throw new StockError("Pick a roll and a status");
    await prisma.roll.update({ where: { id }, data: { status: status as "IN_STOCK" | "CUT" | "FINISHED" } });
  } catch (e) { fail(back, e); }
  revalidatePath("/rolls");
  done(back, "Roll updated");
}

/** Move a full roll to another rack: its meters move with it in the stock ledger. */
export async function moveRoll(form: FormData) {
  const user = await requireUser();
  const back = backTo(form);
  try {
    const id = int(form, "id");
    const toRackId = int(form, "toRackId");
    if (!id || !toRackId) throw new StockError("Pick a roll and a rack");
    await prisma.$transaction(async (tx) => {
      const roll = await tx.roll.findUniqueOrThrow({ where: { id }, include: { rack: true } });
      if (roll.status !== "IN_STOCK") throw new StockError(`Roll ${roll.rollNo} has been cut, so move its meters from the rack page instead`);
      if (roll.rackId === toRackId) throw new StockError("The roll is already on that rack");
      const available = await metersOnRack(roll.articleId, roll.rackId, tx);
      if (available.lt(roll.meters)) throw new StockError(`Rack ${roll.rack.rackNo} shows less stock than this roll; check the rack first`);
      const note = `Roll ${roll.rollNo}`;
      const out = await recordMovement(tx, {
        articleId: roll.articleId, rackId: roll.rackId, meters: roll.meters.neg(), type: "TRANSFER_OUT",
        refType: "roll", refId: roll.id, lotNo: roll.lotNo, note, userId: user.uid,
      });
      await recordMovement(tx, {
        articleId: roll.articleId, rackId: toRackId, meters: roll.meters, type: "TRANSFER_IN",
        refType: "roll", refId: roll.id, lotNo: roll.lotNo, note, userId: user.uid,
      });
      if (!out) throw new StockError("Nothing to move");
      await tx.roll.update({ where: { id }, data: { rackId: toRackId } });
    });
  } catch (e) { fail(back, e); }
  revalidatePath("/rolls");
  done(back, "Roll moved");
}
