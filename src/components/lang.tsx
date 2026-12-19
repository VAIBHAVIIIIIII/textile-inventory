"use client";
import { createContext, useContext } from "react";
import { translate, type Key, type Lang } from "@/lib/i18n";

const Ctx = createContext<Lang>("en");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export function useT() {
  const lang = useContext(Ctx);
  return { lang, t: (k: Key | string) => translate(lang, k) };
}

/** A label in the chosen language with the English word under it (when not English). */
export function Two({ k, className = "" }: { k: Key; className?: string }) {
  const { lang } = useT();
  const main = translate(lang, k);
  const en = translate("en", k);
  return (
    <span className={`flex flex-col leading-tight ${className}`}>
      <span>{main}</span>
      {lang !== "en" && main !== en && <span className="text-[0.7em] font-semibold opacity-75">{en}</span>}
    </span>
  );
}
