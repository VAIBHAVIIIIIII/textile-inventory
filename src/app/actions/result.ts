import { Prisma } from "@prisma/client";
import { TrackError } from "@/lib/services/tracking";

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

/** Run an action and turn known mistakes into a plain message for the screen. */
export async function run<T extends object>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    if (e instanceof TrackError) return { ok: false, error: e.message };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, error: "That is already saved" };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") return { ok: false, error: "Someone else changed this at the same moment. Try again" };
    console.error(e);
    return { ok: false, error: "Something went wrong. Try again" };
  }
}
