import Link from "next/link";
import type { ItemStatus, ItemKind } from "@prisma/client";
import { translate, type Key, type Lang } from "@/lib/i18n";

export const STATUS_STYLE: Record<ItemStatus, string> = {
  RECEIVED: "bg-sky-100 text-sky-900 ring-1 ring-inset ring-sky-200",
  IN_RACK: "bg-emerald-100 text-emerald-900 ring-1 ring-inset ring-emerald-200",
  OUT_OF_RACK: "bg-violet-100 text-violet-900 ring-1 ring-inset ring-violet-200",
  SENT: "bg-slate-800 text-white",
  AT_VADGAON: "bg-cyan-100 text-cyan-900 ring-1 ring-inset ring-cyan-200",
  RETURNED: "bg-amber-100 text-amber-900 ring-1 ring-inset ring-amber-200",
  DAMAGED: "bg-rose-100 text-rose-900 ring-1 ring-inset ring-rose-200",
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
  return link ? <Link href={`/item/${code}`} className="code text-brand hover:underline">{code}</Link> : <span className="code">{code}</span>;
}

/** Page header: coloured icon, title and the page's own buttons on the right. */
export function PageHead({ icon, k, title, sub, tone, lang, children }: { icon: React.ReactNode; k?: Key; title?: string; sub?: string; tone: string; lang: Lang; children?: React.ReactNode }) {
  const main = title ?? translate(lang, k!);
  return (
    <div className="page-head mb-4 flex flex-wrap items-center gap-3 sm:mb-6 sm:gap-4">
      <span className={`chip h-10 w-10 sm:h-12 sm:w-12 [&_svg]:h-5 [&_svg]:w-5 sm:[&_svg]:h-6 sm:[&_svg]:w-6 ${tone}`}>{icon}</span>
      <div className="min-w-0 leading-tight">
        <h1>{main}</h1>
        {sub && <div className="mt-0.5 text-[0.9375rem] text-slate-500">{sub}</div>}
      </div>
      <div className="ml-auto flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function Notice({ kind, children }: { kind: "ok" | "error" | "info"; children: React.ReactNode }) {
  const c = { ok: "bg-emerald-50 text-emerald-900 ring-emerald-200", error: "bg-rose-50 text-rose-900 ring-rose-200", info: "bg-sky-50 text-sky-900 ring-sky-200" }[kind];
  return <div className={`mb-5 rounded-2xl px-4 py-3 text-base font-medium ring-1 ring-inset ${c}`}>{children}</div>;
}

/** A number with its label. tone is a soft background like bg-amber-50; it becomes the dot's colour. */
export function Stat({ label, value, tone = "bg-white", sub }: { label: string; value: React.ReactNode; tone?: string; sub?: string }) {
  const DOT: Record<string, string> = { amber: "bg-amber-400", emerald: "bg-emerald-400", indigo: "bg-indigo-400", pink: "bg-pink-400", rose: "bg-rose-500", sky: "bg-sky-400" };
  const dot = DOT[tone.match(/bg-(\w+)-/)?.[1] ?? ""];
  return (
    <div className="stat-card card p-3 sm:p-5">
      <div className="flex items-center gap-2 text-[0.8125rem] font-medium text-slate-500">
        {dot && <span className={`h-2 w-2 rounded-full ${dot}`} />}
        {label}
      </div>
      <div className="mt-2 text-[1.75rem] font-bold leading-none tracking-tight tabular-nums">{value}</div>
      {sub && <div className="mt-1.5 text-sm text-slate-500">{sub}</div>}
    </div>
  );
}
