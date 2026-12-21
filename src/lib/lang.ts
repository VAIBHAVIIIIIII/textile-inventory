import "server-only";
import { cookies } from "next/headers";
import { parseLang, translate, translateText, type Key, type Lang, type Params } from "./i18n";

export async function getLang(): Promise<Lang> {
  return parseLang((await cookies()).get("lang")?.value);
}

export async function getT() {
  const lang = await getLang();
  return {
    lang,
    t: (k: Key | string, p?: Params) => translate(lang, k, p),
    tx: (text: string | null | undefined) => translateText(lang, text),
  };
}
