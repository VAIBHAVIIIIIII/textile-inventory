import Link from "next/link";
import type { ItemStatus, ItemKind } from "@prisma/client";
import { translate, type Key, type Lang } from "@/lib/i18n";

export const STATUS_STYLE: Record<ItemStatus, string> = {
  RECEIVED: "bg-sky-100 text-sky-900 ring-1 ring-sky-300",
  IN_RACK: "bg-emerald-100 text-emerald-900 ring-1 ring-emerald-300",
  OUT_OF_RACK: "bg-violet-100 text-violet-900 ring-1 ring-violet-300",
  SENT: "bg-slate-800 text-white",
  AT_VADGAON: "bg-cyan-100 text-cyan-900 ring-1 ring-cyan-300",
  RETURNED: "bg-amber-100 text-amber-900 ring-1 ring-amber-300",
  DAMAGED: "bg-rose-100 text-rose-900 ring-1 ring-rose-300",
  FINISHED: "bg-slate-200 text-slate-600",
};

const STATUS_DOT: Record<ItemStatus, string> = {
  RECEIVED: "●", IN_RACK: "●", OUT_OF_RACK: "●", SENT: "➜", AT_VADGAON: "⌂", RETURNED: "↩", DAMAGED: "✕", FINISHED: "○",
};

export function StatusPill({ s, lang }: { s: ItemStatus; lang: Lang }) {
  return <span className={`pill ${STATUS_STYLE[s]}`}><span aria-hidden>{STATUS_DOT[s]}</span>{translate(lang, `st_${s}`)}</span>;
}

export function KindPill({ k, lang }: { k: ItemKind; lang: Lang }) {
  const c = { ROLL: "bg-indigo-50 text-indigo-800", SUITING: "bg-fuchsia-50 text-fuchsia-800", TAGA: "bg-amber-50 text-amber-800", THAAN: "bg-orange-50 text-orange-800", CUT: "bg-teal-50 text-teal-800" }[k];
  return <span className={`pill ${c}`}>{translate(lang, `k_${k}`)}</span>;
}

export function Code({ code, link = true }: { code: string; link?: boolean }) {
  return link ? <Link href={`/item/${code}`} className="code text-put hover:underline">{code}</Link> : <span className="code">{code}</span>;
}

/** Coloured page header: icon, title in the chosen language with English under it. */
export function PageHead({ icon, k, title, tone, lang, children }: { icon: React.ReactNode; k?: Key; title?: string; tone: string; lang: Lang; children?: React.ReactNode }) {
  const main = title ?? translate(lang, k!);
  const en = k ? translate("en", k) : null;
  return (
    <div className={`mb-4 flex flex-wrap items-center gap-3 rounded-3xl px-4 py-3 text-white sm:px-5 ${tone}`}>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">{icon}</span>
      <div className="leading-tight">
        <h1>{main}</h1>
        {lang !== "en" && en && en !== main && <div className="text-sm font-semibold opacity-80">{en}</div>}
      </div>
      <div className="ml-auto flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Notice({ kind, children }: { kind: "ok" | "error" | "info"; children: React.ReactNode }) {
  const c = { ok: "bg-emerald-50 text-emerald-900 border-emerald-300", error: "bg-rose-50 text-rose-900 border-rose-300", info: "bg-sky-50 text-sky-900 border-sky-300" }[kind];
  return <div className={`mb-4 rounded-2xl border-2 px-4 py-3 text-lg font-semibold ${c}`}>{children}</div>;
}

export function Stat({ label, value, tone = "bg-white", sub }: { label: string; value: React.ReactNode; tone?: string; sub?: string }) {
  return (
    <div className={`rounded-2xl p-4 shadow-sm ring-1 ring-slate-200 ${tone}`}>
      <div className="text-sm font-bold opacity-75">{label}</div>
      <div className="mt-1 text-3xl font-extrabold tabular-nums">{value}</div>
      {sub && <div className="text-sm opacity-70">{sub}</div>}
    </div>
  );
}
