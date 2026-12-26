"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScanResult } from "@/lib/services/tracking";
import { lookupAction, putAwayAction, takeOutAction, sendAction, locationChoicesAction } from "@/app/actions/scan";
import { mtr } from "@/lib/meters";
import { MAX_DEPTH } from "@/lib/codes";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconRackIn, IconRackOut, IconScissors, IconReturn, IconTree, IconPrinter, IconRacks } from "../icons";

export type SendChoice = { key: string; label: string; refLabel: string; refRequired: boolean; store: boolean; suiting: boolean; types: string[] };

const STATUS_TONE: Record<string, string> = {
  RECEIVED: "bg-sky-100 text-sky-900", IN_RACK: "bg-emerald-100 text-emerald-900", OUT_OF_RACK: "bg-violet-100 text-violet-900",
  SENT: "bg-slate-800 text-white", AT_VADGAON: "bg-cyan-100 text-cyan-900", RETURNED: "bg-amber-100 text-amber-900", DAMAGED: "bg-rose-100 text-rose-900", FINISHED: "bg-slate-200 text-slate-700",
};
const IN_STOCK = ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "RETURNED"];

type Open = null | { kind: "location" } | { kind: "send"; dest: SendChoice };

/**
 * One window for any label. After scanning a roll or piece, everything that can be done with it
 * is right here: cut, put in a location, take out of its location, send to dispatch, retail,
 * online or a warehouse. A location shows what's in it.
 */
export function ScanScreen({ initial, dests }: { initial: string; dests: SendChoice[] }) {
  const { t } = useT();
  const router = useRouter();
  const [res, setRes] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<Open>(null);
  const [banner, setBanner] = useState<BannerState>(null);
  const [locs, setLocs] = useState<{ value: string; label: string }[]>([]);
  const [loc, setLoc] = useState("");
  const [ref, setRef] = useState("");
  const [sub, setSub] = useState("");
  const first = useRef(initial);

  const scan = useCallback(async (code: string, keepBanner = false) => {
    setBusy(true);
    const r = await lookupAction(code);
    setBusy(false);
    setRes(r);
    setOpen(null);
    if (!keepBanner) setBanner(null);
    if (!keepBanner) beep(r.type === "error" ? "error" : "ok");
  }, []);

  useEffect(() => {
    if (first.current) scan(first.current);
  }, [scan]);
  useEffect(() => {
    if (open?.kind === "location" && !locs.length) locationChoicesAction().then(setLocs).catch(() => {});
  }, [open, locs.length]);

  const done = async (r: { ok: boolean; error?: string; message?: string; warning?: boolean }, code: string, okText?: string) => {
    if (r.ok) {
      setBanner({ kind: r.warning ? "warn" : "ok", text: r.message ?? okText ?? t("Done") });
      beep("ok");
      await scan(code, true);
    } else {
      setBanner({ kind: "error", text: r.error ?? t("Something went wrong. Try again") });
      beep("error");
    }
  };

  const place = async (code: string, rack: string) => {
    if (!rack) return;
    setBusy(true);
    const r = await putAwayAction(rack, code);
    setBusy(false);
    await done(r as never, code);
  };
  const takeOut = async (code: string, rack: string) => {
    setBusy(true);
    const r = await takeOutAction(code, rack, "found_here");
    setBusy(false);
    await done(r.ok ? { ok: true, ...(r.result as { message?: string; warning?: boolean }) } : r, code);
  };
  const send = async (code: string, d: SendChoice) => {
    setBusy(true);
    const r = await sendAction({ codes: [code], destination: d.key, reference: ref || null, platform: sub || null });
    setBusy(false);
    await done(r as never, code, t("{code} sent to {dest}", { code, dest: t(d.label) }));
  };

  const L = ({ href, tone, icon, k }: { href: string; tone: string; icon: React.ReactNode; k: string }) => (
    <Link href={href} className={`flex min-h-12 items-center gap-2 rounded-xl px-3 py-2 text-[0.9375rem] font-semibold text-white shadow-sm active:scale-[0.98] ${tone}`}>
      <span className="shrink-0">{icon}</span>
      <span className="leading-tight">{t(k)}</span>
    </Link>
  );
  const B = ({ onClick, tone, icon, label, on }: { onClick: () => void; tone: string; icon: React.ReactNode; label: string; on?: boolean }) => (
    <button type="button" onClick={onClick} disabled={busy} className={`flex min-h-12 items-center gap-2 rounded-xl px-3 py-2 text-left text-[0.9375rem] font-semibold text-white shadow-sm active:scale-[0.98] disabled:opacity-60 ${tone} ${on ? "ring-4 ring-amber-300" : ""}`}>
      <span className="shrink-0">{icon}</span>
      <span className="leading-tight">{label}</span>
    </button>
  );

  return (
    <div className="space-y-3">
      <ScanBox prompt={t("scanAnything")} sub={t("Roll, piece or rack")} onScan={(c) => (open?.kind === "location" && res?.type === "item" && /^K-/i.test(c.trim()) ? place(res.code, c.trim().toUpperCase()) : scan(c))} busy={busy} />
      <Banner state={banner} />
      {res?.type === "error" && <Banner state={{ kind: "error", text: res.message }} />}
      {res?.type === "rack" && (
        <div className="card card-pad space-y-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="code text-2xl sm:text-3xl">{res.code}</span>
            <span className="font-semibold text-slate-600">{res.name ? t(res.name) : t("Main godown")}</span>
          </div>
          <div className="text-lg font-bold">{t(res.name ? "{n} pieces here" : "{n} pieces in this rack", { n: res.itemCount })}</div>
          <div className="grid grid-cols-2 gap-2">
            <L href={`/put-away?rack=${res.code}`} tone="bg-put" icon={<IconRackIn className="h-6 w-6" />} k="putAway" />
            <L href={`/racks/${res.code}`} tone="bg-ink" icon={<IconRacks className="h-6 w-6" />} k="racks" />
          </div>
        </div>
      )}
      {res?.type === "item" && (() => {
        const inStock = IN_STOCK.includes(res.status);
        const where = res.status === "AT_VADGAON" || res.status === "SENT" ? res.destLabel : res.rack;
        const canCut = inStock && res.leftCm > 0 && res.code.split("-").length <= MAX_DEPTH;
        const canPlace = inStock || (res.status === "DAMAGED");
        const canTakeOut = (res.status === "IN_RACK" || res.status === "DAMAGED") && !!res.rack;
        const sendable = inStock ? dests.filter((d) => !(res.status === "AT_VADGAON" && (res.destination ?? "vadgaon") === d.key)) : [];
        return (
          <div className="card card-pad space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="code text-2xl sm:text-3xl">{res.code}</span>
              <span className="pill bg-indigo-50 text-indigo-800">{t(`k_${res.kind}`)}</span>
              <span className={`pill ${STATUS_TONE[res.status]}`}>{t(`st_${res.status}`)}</span>
              {res.rollNo && <span className="text-sm text-slate-500">{t("Roll no.")} <b className="font-mono text-ink">{res.rollNo}</b></span>}
              {res.delivery && <Link href={`/dispatch/${res.delivery}`} className="pill bg-amber-100 text-amber-900">{t("On delivery {no}", { no: res.delivery })}</Link>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Fact label={t("metersLeft")} value={mtr(res.leftCm)} big />
              <Fact label={t("Location")} value={where || "—"} mono={!!res.rack && res.status !== "SENT" && res.status !== "AT_VADGAON"} />
              <Fact label={t("category")} value={res.category} />
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {canCut && <L href={`/cut?code=${res.code}`} tone="bg-cut" icon={<IconScissors className="h-6 w-6" />} k="cut" />}
              {canPlace && <B onClick={() => setOpen(open?.kind === "location" ? null : { kind: "location" })} on={open?.kind === "location"} tone="bg-put" icon={<IconRackIn className="h-6 w-6" />} label={t(canTakeOut ? "Move" : "Add to a location")} />}
              {canTakeOut && <B onClick={() => takeOut(res.code, res.rack!)} tone="bg-out" icon={<IconRackOut className="h-6 w-6" />} label={t("Remove from location")} />}
              {res.status === "SENT" && <L href={`/return?code=${res.code}`} tone="bg-ret" icon={<IconReturn className="h-6 w-6" />} k="returnPiece" />}
            </div>
            {sendable.length > 0 && (
              <div>
                <div className="section-title !mb-1.5">{t("Send to")}</div>
                <div className="grid grid-cols-3 gap-2">
                  {sendable.filter((d) => res.kind !== "SUITING" || d.suiting).map((d) => {
                    const on = open?.kind === "send" && open.dest.key === d.key;
                    return (
                      <button key={d.key} type="button" disabled={busy} aria-pressed={on}
                        onClick={() => {
                          // Dispatch goes on a delivery (customer, invoice, packing list).
                          if (d.key === "dispatch") return router.push(`/dispatch?add=${res.code}`);
                          setRef(""); setSub(""); setOpen(on ? null : { kind: "send", dest: d });
                        }}
                        className={`min-h-10 rounded-xl px-2 py-1.5 text-[0.8125rem] font-semibold leading-tight text-white shadow-sm transition active:scale-[0.97] disabled:opacity-60 ${d.store ? "bg-cyan-700" : d.key === "discard" ? "bg-slate-500" : "bg-send"} ${on ? "ring-4 ring-amber-300" : ""}`}>
                        {t(d.label)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Link href={`/item/${res.code}`} className="btn btn-sm"><IconTree className="h-4 w-4" /> {t("history")}</Link>
              <Link href={`/labels/print?codes=${res.code}`} className="btn btn-sm"><IconPrinter className="h-4 w-4" /> {t("printLabel")}</Link>
            </div>

            {open?.kind === "location" && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <div className="mb-2 font-semibold">{t("Which location?")}</div>
                <div className="flex gap-2">
                  <select value={loc} onChange={(e) => setLoc(e.target.value)} className="input input-sm min-w-0 flex-1" aria-label={t("Location")}>
                    <option value="">{t("Choose…")}</option>
                    {locs.filter((l) => l.value !== res.rack).map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                  <button className="btn btn-primary btn-sm" disabled={busy || !loc} onClick={() => place(res.code, loc)}>{t("Save")}</button>
                </div>
                <p className="mt-2 text-sm text-slate-600">{t("Or scan the location label in the box above.")}</p>
              </div>
            )}
            {open?.kind === "send" && (
              <form className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3" onSubmit={(e) => { e.preventDefault(); send(res.code, open.dest); }}>
                <div className="font-semibold">{t("Send {code} to {dest}", { code: res.code, dest: t(open.dest.label) })}</div>
                {open.dest.types.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {open.dest.types.map((x) => (
                      <button type="button" key={x} onClick={() => setSub(x)} className={`chip ${sub === x ? "bg-ink text-white" : ""}`}>{t(x)}</button>
                    ))}
                  </div>
                )}
                <label className="block">
                  <span className="label">{t(open.dest.refLabel)}{open.dest.refRequired ? " *" : ""}</span>
                  <input value={ref} onChange={(e) => setRef(e.target.value)} className="input input-sm" />
                </label>
                <button className="btn btn-primary btn-sm" disabled={busy || (open.dest.refRequired && !ref.trim()) || (open.dest.types.length > 0 && !sub)}>{t("Send")}</button>
              </form>
            )}
          </div>
        );
      })()}
    </div>
  );
}

function Fact({ label, value, big, mono }: { label: string; value: string; big?: boolean; mono?: boolean }) {
  return (
    <div className="rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200">
      <div className="text-xs font-semibold text-slate-500">{label}</div>
      <div className={`${big ? "text-xl" : "text-base"} truncate font-bold ${mono ? "font-mono" : ""}`}>{value}</div>
    </div>
  );
}
