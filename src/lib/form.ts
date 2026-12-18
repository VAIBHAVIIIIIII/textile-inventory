import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { StockError } from "./services/stock";

export const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};
export const optStr = (f: FormData, k: string) => str(f, k) || null;
export const int = (f: FormData, k: string) => {
  const n = parseInt(str(f, k), 10);
  return Number.isFinite(n) ? n : null;
};
export const dateOrNow = (f: FormData, k: string) => {
  const s = str(f, k);
  if (!s) return new Date();
  // Date inputs are IST calendar days; keep the current time of day so ordering stays natural.
  const now = new Date();
  const istNow = new Date(now.getTime() + 330 * 60000);
  if (s === istNow.toISOString().slice(0, 10)) return now;
  return new Date(`${s}T12:00:00+05:30`);
};

/** Turn known errors into a friendly message and send the user back to the form. */
export function fail(path: string, e: unknown): never {
  if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
  let msg = "Something went wrong. Please try again.";
  if (e instanceof StockError) msg = e.message;
  else if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    msg = `That ${(e.meta?.target as string[] | undefined)?.join(", ") ?? "value"} is already used`;
  } else if (e instanceof Error && e.message && !(e instanceof Prisma.PrismaClientKnownRequestError)) msg = e.message;
  else console.error(e);
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}error=${encodeURIComponent(msg)}`);
}

export function done(path: string, notice: string): never {
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}notice=${encodeURIComponent(notice)}`);
}
