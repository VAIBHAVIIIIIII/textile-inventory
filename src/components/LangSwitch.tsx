"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LANGS } from "@/lib/i18n";
import { setLang } from "@/app/actions/auth";
import { useT } from "./lang";

/**
 * Language switch: English, Hindi or Marathi. The choice is saved on this phone or computer and
 * every page then loads in that language.
 */
export function LangSwitch({ big = false }: { big?: boolean }) {
  const { lang, t } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label={t("Language")} className={`flex overflow-hidden rounded-xl border border-white/40 ${pending ? "opacity-60" : ""}`}>
      {LANGS.map((l) => (
        <button
          key={l.key}
          type="button"
          aria-pressed={lang === l.key}
          disabled={pending}
          onClick={() => l.key !== lang && start(async () => { await setLang(l.key); router.refresh(); })}
          className={`${big ? "min-h-14 px-5 text-lg" : "min-h-10 px-2.5 text-sm sm:px-3"} font-bold ${lang === l.key ? "bg-white text-ink" : "text-white hover:bg-white/15"}`}
        >
          {big ? l.label : <><span className="sm:hidden">{l.short}</span><span className="hidden sm:inline">{l.label}</span></>}
        </button>
      ))}
    </div>
  );
}
