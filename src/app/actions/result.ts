import { Prisma } from "@prisma/client";
import { TrackError } from "@/lib/services/tracking";
import { getLang } from "@/lib/lang";
import { render, translate, type Lang, type Msg } from "@/lib/i18n";

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string };

/** Put any result line (msg) into the reader's language as message. */
export function localize<T>(lang: Lang, v: T): T {
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (o.msg && typeof o.msg === "object") o.message = render(lang, o.msg as Msg);
    for (const k of Object.keys(o)) if (k !== "msg" && o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) localize(lang, o[k]);
  }
  return v;
}

/** Run an action and turn known mistakes into a plain message for the screen, in the reader's language. */
export async function run<T extends object>(fn: () => Promise<T>): Promise<Result<T>> {
  const lang = await getLang();
  try {
    return localize(lang, { ok: true as const, ...(await fn()) });
  } catch (e) {
    if (e instanceof TrackError) return { ok: false, error: render(lang, e.msg) };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, error: translate(lang, "That is already saved") };
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") return { ok: false, error: translate(lang, "Someone else changed this at the same moment. Try again") };
    console.error(e);
    return { ok: false, error: translate(lang, "Something went wrong. Try again") };
  }
}
