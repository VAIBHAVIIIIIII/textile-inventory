"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { ItemKind, ItemStatus } from "@prisma/client";
import { KindPill, StatusPill } from "./ui";
import { useT } from "./lang";
import { mtr } from "@/lib/meters";
import { IconDownload, IconChevron } from "./icons";
import { ItemThumbnail } from "./ItemThumbnail";

export type StockRow = {
  code: string; kind: ItemKind; status: ItemStatus; category: string; count: number | null; leftCm: number; usableCm: number;
  where: string; cameIn: string; rollNo: string | null; millRollNo?: string | null; materialNo?: string | null;
};

const COLS = [
  { key: "code", label: "Unique no" },
  { key: "rollNo", label: "Roll no." },
  { key: "meters", label: "Meters" },
  { key: "millRollNo", label: "Mill roll no.", owner: true },
  { key: "materialNo", label: "Material no.", owner: true },
  { key: "kind", label: "Type" },
  { key: "status", label: "Status" },
  { key: "where", label: "Location" },
  { key: "category", label: "Category" },
  { key: "count", label: "Count" },
  { key: "cameIn", label: "Came in" },
] as const;
type ColKey = (typeof COLS)[number]["key"];
// Her default (Dec 26): unique no., our roll no., meters and location. More by choice.
const DEFAULT: ColKey[] = ["code", "rollNo", "meters", "where"];
const STORE_KEY = "rollcall.stock.columns.v2";
const VIEW_KEY = "rollcall.stock.view";

/**
 * The stock list: choose the columns (kept on this phone or computer), the header stays in view
 * while scrolling, and the list can be saved as a picture to send on WhatsApp.
 */
export function StockTable({ rows, owner, total, meters, excelHref, title }: { rows: StockRow[]; owner: boolean; total: number; meters: number; excelHref: string | null; title: string }) {
  const { lang, t } = useT();
  const [cols, setCols] = useState<ColKey[]>(DEFAULT);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<"list" | "cards">("list");
  const shot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try { const c = JSON.parse(localStorage.getItem(STORE_KEY) ?? "null"); if (Array.isArray(c)) setCols(c); } catch {}
    const v = localStorage.getItem(VIEW_KEY); if (v === "list" || v === "cards") setView(v);
  }, []);
  const pickView = (v: "list" | "cards") => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch {} };
  const choose = (k: ColKey, on: boolean) => {
    const next = COLS.map((c) => c.key).filter((x) => (x === k ? on : cols.includes(x)));
    setCols(next);
    try { localStorage.setItem(STORE_KEY, JSON.stringify(next)); } catch {}
  };
  const shown = COLS.filter((c) => cols.includes(c.key) && (!("owner" in c) || owner));

  const picture = async () => {
    if (!shot.current) return;
    setBusy(true);
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(shot.current, { backgroundColor: "#ffffff", pixelRatio: 2, cacheBust: true });
      const name = `stock-${new Date().toISOString().slice(0, 10)}.png`;
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], name, { type: "image/png" });
      // On a phone, share straight to WhatsApp; elsewhere, download the picture.
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title });
      else { const a = document.createElement("a"); a.href = url; a.download = name; a.click(); }
    } catch { /* the person closed the share sheet */ }
    setBusy(false);
  };

  const cell = (r: StockRow, k: ColKey) => {
    switch (k) {
      case "code": return <Link href={`/item/${r.code}`} className="stock-item-link flex items-center gap-2 text-brand hover:underline"><ItemThumbnail kind={r.kind} /><span className="code">{r.code}</span><IconChevron className="h-4 w-4 shrink-0 text-slate-400" /></Link>;
      case "rollNo": return <span className="font-mono font-semibold">{r.rollNo || "—"}</span>;
      case "millRollNo": return <span className="font-mono text-slate-600">{r.millRollNo || "—"}</span>;
      case "materialNo": return <span className="font-mono">{r.materialNo || "—"}</span>;
      case "meters": return <span className="font-semibold tabular-nums">{mtr(r.leftCm)}</span>;
      case "kind": return <KindPill k={r.kind} lang={lang} />;
      case "status": return <StatusPill s={r.status} lang={lang} />;
      case "where": return /^K-/.test(r.where) ? <span className="font-mono text-[0.8125rem] whitespace-nowrap">{r.where}</span> : <span className="whitespace-nowrap text-[0.8125rem]">{r.where || "—"}</span>;
      case "category": return <span className="font-semibold">{r.category}</span>;
      case "count": return r.count ?? "—";
      case "cameIn": return <span className="whitespace-nowrap text-[0.8125rem] text-slate-500">{r.cameIn}</span>;
    }
  };

  return (
    <div className="stock-table space-y-3">
      <div className="stock-toolbar flex flex-wrap items-center gap-2">
        <div className="stock-totals mr-auto text-sm"><b className="tabular-nums">{total}</b> {t("pieces")} · <b className="tabular-nums">{mtr(meters)}</b></div>
        <div role="group" aria-label={t("View")} className="flex overflow-hidden rounded-lg border border-slate-200 bg-white text-xs font-semibold shadow-sm">
          {(["list", "cards"] as const).map((v) => (
            <button key={v} onClick={() => pickView(v)} aria-pressed={view === v} className={`min-h-8 px-3 transition ${view === v ? "bg-ink text-white" : "hover:bg-slate-50"}`}>{t(v === "list" ? "List" : "Cards")}</button>
          ))}
        </div>
        <div className="relative">
          <button className="btn btn-sm" onClick={() => setOpen(!open)} aria-expanded={open}>{t("Columns")}</button>
          {open && (
            <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
              {COLS.filter((c) => !("owner" in c) || owner).map((c) => (
                <label key={c.key} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 hover:bg-slate-50">
                  <input type="checkbox" checked={cols.includes(c.key)} disabled={c.key === "code"} onChange={(e) => choose(c.key, e.target.checked)} className="h-4 w-4" />
                  <span className="text-[0.9375rem]">{t(c.label)}</span>
                </label>
              ))}
            </div>
          )}
        </div>
        {excelHref && <a href={excelHref} className="btn btn-sm"><IconDownload className="h-4 w-4" /> {t("Download")}</a>}
        <button className="btn btn-sm" onClick={picture} disabled={busy || !rows.length}>{busy ? "…" : t("Picture for WhatsApp")}</button>
      </div>
      {view === "cards" ? (
        <div ref={shot} className="stock-results stock-cards grid max-h-[calc(100vh-15rem)] grid-cols-2 gap-2 overflow-auto rounded-xl bg-paper p-0.5 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map((r) => (
            <Link key={r.code} href={`/item/${r.code}`} className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-baseline justify-between gap-2">
                <span className="flex items-center gap-1.5 min-w-0"><ItemThumbnail kind={r.kind} /><span className="truncate font-semibold">{r.rollNo ? `${t("Roll no.")} ${r.rollNo}` : t(`k_${r.kind}`)}</span></span>
                <span className="shrink-0 text-sm font-bold tabular-nums">{mtr(r.leftCm)}</span>
              </div>
              <div className="mt-0.5 text-xs text-slate-500 code">{r.code}</div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <KindPill k={r.kind} lang={lang} />
                <span className="truncate font-mono text-[0.6875rem] text-slate-600">{r.where || t("No location yet")}</span>
              </div>
            </Link>
          ))}
          {!rows.length && <div className="col-span-full p-6 text-center text-slate-500">{t("Nothing found.")}</div>}
        </div>
      ) : (
      <div className="stock-results card max-h-[calc(100vh-15rem)] overflow-auto">
        <div ref={shot} className="bg-white">
          <table className="tbl text-[0.875rem]">
            <thead className="sticky top-0 z-10">
              <tr>{shown.map((c) => <th key={c.key} className={c.key === "meters" || c.key === "count" ? "num" : ""}>{t(c.label)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.code}>{shown.map((c) => <td key={c.key} className={`py-2 ${c.key === "meters" || c.key === "count" ? "num" : ""}`}>{cell(r, c.key)}</td>)}</tr>
              ))}
              {!rows.length && <tr><td colSpan={shown.length} className="p-8 text-center text-slate-500">{t("Nothing found.")}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      )}
      {total > rows.length && <div className="text-center text-sm text-slate-500">{t("Showing the newest {n} of {total}. Narrow the search, or download Excel for all.", { n: rows.length, total })}</div>}
    </div>
  );
}
