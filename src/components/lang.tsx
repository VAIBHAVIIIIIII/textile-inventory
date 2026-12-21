"use client";
import { createContext, useContext } from "react";
import { translate, translateText, render, type Key, type Lang, type Msg, type Params } from "@/lib/i18n";

const Ctx = createContext<Lang>("en");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useT() {
  const lang = useContext(Ctx);
  return {
    lang,
    t: (k: Key | string, p?: Params) => translate(lang, k, p),
    tx: (text: string | null | undefined) => translateText(lang, text),
    tm: (m: Msg) => render(lang, m),
  };
}
