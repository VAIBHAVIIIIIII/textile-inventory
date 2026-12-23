import "server-only";
import { translate, translateText, type Key, type Lang, type Params } from "./i18n";

/** The app is English only for now. The Hindi and Marathi words are kept in i18n-text.ts. */
export async function getLang(): Promise<Lang> {
  return "en";
}

export async function getT() {
  const lang = await getLang();
  return {
    lang,
    t: (k: Key | string, p?: Params) => translate(lang, k, p),
    tx: (text: string | null | undefined) => translateText(lang, text),
  };
}
