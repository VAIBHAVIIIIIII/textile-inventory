"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LANGS } from "@/lib/i18n";
import { setLang } from "@/app/actions/auth";
import { useT } from "./lang";

export function LangSwitch() {
  const { lang } = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <select
      value={lang}
      disabled={pending}
      aria-label="Language"
      onChange={(e) => start(async () => { await setLang(e.target.value); router.refresh(); })}
      className="rounded-xl border border-white/30 bg-transparent px-2 py-2 text-sm font-bold [&>option]:text-ink"
    >
      {LANGS.map((l) => (
        <option key={l.key} value={l.key}>{l.label}</option>
      ))}
    </select>
  );
}
