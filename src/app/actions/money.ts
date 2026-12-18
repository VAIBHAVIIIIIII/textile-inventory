"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { str, optStr, int, dateOrNow, fail, done } from "@/lib/form";
import { addCashEntry } from "@/lib/services/money";

export async function cashEntryAction(form: FormData) {
  const user = await requireOwner();
  const direction = str(form, "direction") === "IN" ? "IN" : "OUT";
  const back = `/money/new?dir=${direction}`;
  try {
    await addCashEntry({
      direction, category: str(form, "category"), amount: str(form, "amount"), date: dateOrNow(form, "date"),
      mode: str(form, "mode"), paidTo: optStr(form, "paidTo"), reference: optStr(form, "reference"), notes: optStr(form, "notes"),
      userId: user.uid,
    });
  } catch (e) {
    fail(back, e);
  }
  revalidatePath("/money");
  done("/money", direction === "IN" ? "Money in recorded" : "Expense recorded");
}

export async function deleteCashEntry(form: FormData) {
  await requireOwner();
  const id = int(form, "id");
  if (id) await prisma.cashEntry.delete({ where: { id } }).catch(() => null);
  revalidatePath("/money");
  done(`/money${str(form, "back") ? `?${str(form, "back")}` : ""}`, "Entry removed");
}
