import "server-only";
import { cookies } from "next/headers";
import { parseLang, translate, type Key, type Lang } from "./i18n";

export async function getLang(): Promise<Lang> {
  return parseLang((await cookies()).get("lang")?.value);
}

export async function getT() {
  const lang = await getLang();
  return { lang, t: (k: Key | string) => translate(lang, k) };
}
