"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useT } from "./lang";
import { mtr } from "@/lib/meters";

export type Loc = { code: string; name: string | null; pieces: number; cm: number };
export type LocGroup = { title: string; list: Loc[] };
export type StoreBox = { key: string; label: string; pieces: number; cm: number };

const VIEW_KEY = "rollcall.locations.view";

/** Locations as boxes or as a list, with a search box. The choice of view is kept on this device. */
export function LocationBoard({ groups, stores }: { groups: LocGroup[]; stores: StoreBox[] }) {
  const { t } = useT();
  const [q, setQ] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  useEffect(() => { const v = localStorage.getItem(VIEW_KEY); if (v === "grid" || v === "list") setView(v); }, []);
  const pick = (v: "grid" | "list") => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch {} };
  const needle = q.trim().toUpperCase();
  const match = (l: Loc) => !needle || l.code.includes(needle) || (l.name ?? "").toUpperCase().includes(needle);
  const maxCm = Math.max(1, ...groups.flatMap((g) => g.list.map((l) => l.cm)));
  const shown = groups.map((g) => ({ ...g, list: g.list.filter(match) })).filter((g) => g.list.length);
  const storesShown = stores.filter((s) => !needle || s.label.toUpperCase().includes(needle));

  return (
    <div className="location-board space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search a location, like A01 or OPEN")} className="input input-sm max-w-xs flex-1" aria-label={t("Search")} />
        <div role="group" aria-label={t("View")} className="flex overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <button onClick={() => pick("grid")} aria-pressed={view === "grid"} className={`min-h-10 px-4 text-sm font-semibold ${view === "grid" ? "bg-ink text-white" : "hover:bg-slate-50"}`}>{t("Boxes")}</button>
          <button onClick={() => pick("list")} aria-pressed={view === "list"} className={`min-h-10 px-4 text-sm font-semibold ${view === "list" ? "bg-ink text-white" : "hover:bg-slate-50"}`}>{t("List")}</button>
        </div>
      </div>

      {shown.map((g) => (
        <section key={g.title}>
          <div className="section-title">{g.title} · {g.list.length}</div>
          {view === "grid" ? (
            <div className="location-grid grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              {g.list.map((l) => (
                <Link key={l.code} href={`/racks/${l.code}`} className={`rounded-xl border p-2.5 transition hover:border-slate-300 hover:shadow-sm ${l.pieces ? "border-slate-200 bg-white" : "border-dashed border-slate-200 bg-slate-50"}`}>
                  <div className="code truncate text-[0.9375rem]">{l.code}</div>
                  {l.name && <div className="truncate text-xs text-slate-500">{t(l.name)}</div>}
                  <div className="mt-1 text-[0.8125rem] font-semibold">{l.pieces ? t(l.pieces === 1 ? "{n} piece" : "{n} pieces", { n: l.pieces }) : t("Empty")}</div>
                  <div className="text-xs text-slate-500">{l.pieces ? mtr(l.cm) : "\u00a0"}</div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-put" style={{ width: `${Math.round((l.cm / maxCm) * 100)}%` }} /></div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="card divide-y divide-slate-100">
              {g.list.map((l) => (
                <Link key={l.code} href={`/racks/${l.code}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                  <span className="code w-32 shrink-0">{l.code}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-slate-500">{l.name ? t(l.name) : ""}</span>
                  <span className="text-sm font-semibold">{l.pieces ? t(l.pieces === 1 ? "{n} piece" : "{n} pieces", { n: l.pieces }) : t("Empty")}</span>
                  <span className="w-20 text-right text-sm tabular-nums text-slate-500">{l.pieces ? mtr(l.cm) : ""}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      ))}

      {storesShown.length > 0 && (
        <section>
          <div className="section-title">{t("Warehouses")}</div>
          <div className="grid gap-2 sm:grid-cols-3">
            {storesShown.map((s) => (
              <Link key={s.key} href={`/stock?status=store:${s.key}`} className="rounded-xl border border-cyan-200 bg-white p-3 hover:shadow-sm">
                <div className="font-semibold">{t(s.label)}</div>
                <div className="text-sm text-slate-500">{t(s.pieces === 1 ? "{n} piece" : "{n} pieces", { n: s.pieces })} · {mtr(s.cm)}</div>
              </Link>
            ))}
          </div>
          <p className="mt-2 text-sm text-slate-500">{t("A warehouse has no locations inside it. Pieces sent there stay in stock until they are sent on or brought back.")}</p>
        </section>
      )}
      {!shown.length && !storesShown.length && <p className="text-slate-500">{t("Nothing found.")}</p>}
    </div>
  );
}
