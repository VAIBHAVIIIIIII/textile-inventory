"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { locationChoicesAction, lookupAction, putAwayAction, sendAction } from "@/app/actions/scan";
import type { Destination } from "@/lib/settings";
import type { ScanResult } from "@/lib/services/tracking";
import { mtr } from "@/lib/meters";
import { Banner, type BannerState } from "../Banner";
import { useFloorRequest } from "../ConnectionNotice";
import { IconMove, IconPrinter, IconRackIn, IconTruck } from "../icons";
import { useT } from "../lang";

type Piece = Extract<ScanResult, { type: "item" }>;
export type FollowThrough = "sent" | "assigned" | "warehouse" | "delivery" | "deferred" | "unavailable";
export type CutHandlingSettings = { destinations: Destination[]; platforms: string[] };
type Mode = "send" | "move" | "assign";

export function CutDisposition({ code, title, meters, newPiece, settings, onResolved, onBusy }: {
  code: string; title: string; meters: number; newPiece: boolean; settings: CutHandlingSettings;
  onResolved: (code: string, result: FollowThrough | null) => void;
  onBusy: (code: string, busy: boolean) => void;
}) {
  const { t } = useT();
  const [piece, setPiece] = useState<Piece | null>(null);
  const [resolved, setResolved] = useState<FollowThrough | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [destination, setDestination] = useState("");
  const [location, setLocation] = useState("");
  const [locations, setLocations] = useState<{ value: string; label: string }[]>([]);
  const [reference, setReference] = useState("");
  const [platform, setPlatform] = useState("");
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const [locationError, setLocationError] = useState(false);
  const inFlight = useRef(false);
  const started = useRef(false);
  const request = useFloorRequest(setBusy, setBanner);
  useEffect(() => { onBusy(code, busy); return () => onBusy(code, false); }, [busy, code, onBusy]);

  const finish = (result: FollowThrough | null) => {
    setResolved(result);
    onResolved(code, result);
    if (result) setMode(null);
  };

  const refresh = async () => {
    const result = await request(() => lookupAction(code));
    if (!result) return;
    if (result.type !== "item") {
      setBanner({ kind: "error", text: result.type === "error" ? result.message : t("Choose the correct piece.") });
      return;
    }
    setPiece(result);
    setBanner(null);
    if (result.status === "SENT") finish("sent");
    else if (result.delivery) finish("delivery");
    else if (result.rack) finish("assigned");
    else if (result.status === "FINISHED" || result.status === "DAMAGED" || result.leftCm <= 0) finish("unavailable");
    else if (resolved === "warehouse" && result.status === "AT_VADGAON") finish("warehouse");
    else if (resolved === "deferred") finish("deferred");
    else finish(null);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    refresh();
    // The initial lookup runs once for this result; refresh is always explicit afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const chooseMode = (next: Mode) => {
    setMode(next);
    setDestination("");
    setReference("");
    setPlatform("");
    setLocation("");
    setBanner(null);
    if (next !== "send") {
      setLocationError(false);
      locationChoicesAction().then(setLocations).catch(() => setLocationError(true));
    }
  };
  const expect = piece ? { status: piece.status, leftCm: piece.leftCm, destination: piece.destination } : null;
  const eligible = piece && !piece.rack && !piece.delivery && piece.leftCm > 0 &&
    ["RECEIVED", "OUT_OF_RACK", "AT_VADGAON", "RETURNED"].includes(piece.status);
  const availableDestinations = settings.destinations.filter((d) =>
    (mode === "move" ? !!d.store && d.key !== piece?.destination : !d.store && d.key !== "dispatch") &&
    (piece?.kind !== "SUITING" || d.suiting));
  const dest = availableDestinations.find((d) => d.key === destination);
  const readyToSend = eligible && !!dest && (!dest.refRequired || !!reference.trim()) && (dest.key !== "online" || !!platform.trim());

  const saveDestination = async () => {
    if (!readyToSend || !expect || !piece || !dest || busy || resolved || inFlight.current) return;
    inFlight.current = true;
    try {
      const r = await request(() => sendAction({ codes: [code], destination: dest.key, reference, platform: platform || null, expected: expect }), true);
      if (!r) return;
      if (!r.ok) { setBanner({ kind: "error", text: r.error }); return; }
      setPiece({ ...piece, status: dest.store ? "AT_VADGAON" : "SENT", destination: dest.key, destLabel: r.destination, rack: null });
      finish(dest.store ? "warehouse" : "sent");
      setBanner({ kind: "ok", text: t(dest.store ? "{code} transferred to {dest}" : "{code} sent to {dest}", { code, dest: t(r.destination) }) });
    } finally { inFlight.current = false; }
  };

  const saveLocation = async () => {
    if (!eligible || !expect || !piece || !location.trim() || busy || resolved || inFlight.current) return;
    inFlight.current = true;
    try {
      const r = await request(() => putAwayAction(location.trim(), code, null, true, expect), true);
      if (!r) return;
      if (!r.ok) { setBanner({ kind: "error", text: r.error }); return; }
      setPiece({ ...piece, status: "IN_RACK", rack: r.rack, destination: null, destLabel: "" });
      finish("assigned");
      setBanner({ kind: "ok", text: r.message });
    } finally { inFlight.current = false; }
  };

  const where = piece?.rack || (piece?.destination ? t(piece.destLabel) : null);
  const dispatchParams = new URLSearchParams({ add: code, cut: "1", status: piece?.status ?? "", cm: String(piece?.leftCm ?? ""), destination: piece?.destination ?? "" });
  const printHref = `/labels/print?codes=${encodeURIComponent(code)}`;
  return (
    <section className="card card-pad min-w-0 space-y-3" aria-label={title}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">{title}</h2>
          <div className="code text-xl">{code}</div>
          <div className="text-sm text-slate-600">{mtr(piece?.leftCm ?? meters)}{piece ? ` · ${t(`k_${piece.kind}`)}` : ""}</div>
        </div>
        <a href={printHref} target="_blank" rel="noopener noreferrer" className="btn btn-sm border-ink text-ink">
          <IconPrinter className="h-5 w-5" /> {t(newPiece ? "Print new label" : "Print updated label")}
        </a>
      </div>
      {piece && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="pill bg-slate-100 text-slate-800">{t(`st_${piece.status}`)}</span>
          {where && <span className="font-semibold">{where}</span>}
          {piece.delivery && <a href={`/dispatch/${encodeURIComponent(piece.delivery)}`} target="_blank" rel="noopener noreferrer" className="text-brand underline">{t("Delivery {no}", { no: piece.delivery })}</a>}
        </div>
      )}
      <Banner state={banner} />
      {resolved ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
          {t(resolved === "assigned" ? "Location assigned. Print the updated label." :
            resolved === "sent" ? "Transfer recorded. Print the updated label." :
            resolved === "warehouse" ? "Warehouse transfer recorded. Print the updated label." :
            resolved === "delivery" ? "Added to a delivery. Not dispatched yet." :
            resolved === "deferred" ? "Handling deferred. The piece remains in its recorded inventory state." :
            "This piece is not available for further handling. Check its history.")}
          {resolved === "deferred" && <button type="button" className="btn btn-sm mt-2" onClick={() => finish(null)}>{t("Resume handling")}</button>}
        </div>
      ) : eligible ? (
        <>
          <div className="text-sm font-semibold">{t("Select the next action for this piece")}</div>
          <div className="action-choice-group flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => chooseMode("send")} aria-pressed={mode === "send"} className={`btn btn-sm whitespace-normal min-w-0 leading-tight ${mode === "send" ? "bg-send border-send text-white" : ""}`}><IconTruck className="h-5 w-5" />{t("Send")}</button>
            <button type="button" disabled={busy} onClick={() => chooseMode("move")} aria-pressed={mode === "move"} className={`btn btn-sm whitespace-normal min-w-0 leading-tight ${mode === "move" ? "bg-mov border-mov text-white" : ""}`}><IconMove className="h-5 w-5" />{t("Transfer to a new location")}</button>
            <button type="button" disabled={busy} onClick={() => chooseMode("assign")} aria-pressed={mode === "assign"} className={`btn btn-sm whitespace-normal min-w-0 leading-tight ${mode === "assign" ? "bg-put border-put text-white" : ""}`}><IconRackIn className="h-5 w-5" />{t("Assign location")}</button>
          </div>

          {mode === "send" && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <label className="block">
                <span className="label">{t("Select destination")}</span>
                <select aria-label={t("Select destination")} className="input input-sm" value={destination} onChange={(e) => { setDestination(e.target.value); setReference(""); setPlatform(""); }}>
                  <option value="">{t("Choose…")}</option>
                  {availableDestinations.map((d) => <option key={d.key} value={d.key}>{t(d.label)}</option>)}
                </select>
              </label>
              <a href={`/dispatch?${dispatchParams.toString()}`} target="_blank" rel="noopener noreferrer" className="btn btn-sm w-full">{t("Dispatch with customer and invoice")}</a>
              <p className="text-xs text-slate-600">{t("The dispatch form opens with this piece selected. Return here and refresh after arranging delivery.")}</p>
            </div>
          )}

          {(mode === "assign" || mode === "move") && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <form onSubmit={(e) => { e.preventDefault(); saveLocation(); }} className="space-y-2">
                <label className="block">
                  <span className="label">{t(mode === "move" ? "New location" : "Location")}</span>
                  <select aria-label={t("Choose location")} className="input input-sm" value={locations.some((l) => l.value === location) ? location : ""} onChange={(e) => { setLocation(e.target.value); setDestination(""); }}>
                    <option value="">{t("Choose…")}</option>
                    {locations.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                  </select>
                </label>
                {locationError && <p className="text-xs text-ret">{t("Location list unavailable. Type the location code instead.")}</p>}
                <label className="block">
                  <span className="label">{t("Scan or type location code")}</span>
                  <input value={location} onChange={(e) => { setLocation(e.target.value); setDestination(""); }} className="input input-sm font-mono uppercase" placeholder="K-01" />
                </label>
                <button type="submit" disabled={busy || !location.trim()} className="btn btn-go w-full">{t(mode === "move" ? "Confirm transfer" : "Assign location")}</button>
              </form>
              {mode === "move" && availableDestinations.length > 0 && <label className="block">
                <span className="label">{t("Or transfer to a warehouse")}</span>
                <select aria-label={t("Transfer to a warehouse")} className="input input-sm" value={destination} onChange={(e) => { setDestination(e.target.value); setLocation(""); setReference(""); }}>
                  <option value="">{t("Choose…")}</option>
                  {availableDestinations.map((d) => <option key={d.key} value={d.key}>{t(d.label)}</option>)}
                </select>
              </label>}
            </div>
          )}

          {dest && (mode === "send" || mode === "move") && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {dest.key === "online" && <label className="block"><span className="label">{t("Which site?")} *</span>
                <select aria-label={t("Which site?")} value={platform} onChange={(e) => setPlatform(e.target.value)} className="input input-sm">
                  <option value="">{t("Choose…")}</option>
                  {settings.platforms.map((p) => <option key={p} value={p}>{t(p)}</option>)}
                </select>
              </label>}
              <label className="block"><span className="label">{t(dest.refLabel)}{dest.refRequired ? " *" : ""}</span>
                <input value={reference} onChange={(e) => setReference(e.target.value)} className="input input-sm" />
              </label>
              <button type="button" disabled={busy || !readyToSend} onClick={saveDestination} className="btn btn-go w-full">{t(mode === "move" ? "Confirm transfer" : "Confirm send")}</button>
            </div>
          )}
          <button type="button" disabled={busy} className="btn btn-sm" onClick={() => finish("deferred")}>{t("Handle later")}</button>
        </>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} className="btn btn-sm" onClick={refresh}>{t("Refresh status")}</button>
        <Link href={`/item/${encodeURIComponent(code)}`} target="_blank" rel="noopener noreferrer" className="btn btn-sm">{t("history")}</Link>
      </div>
      <p className="text-xs text-slate-500">{t("The current label opens in a new tab. Select Print there and return here.")}</p>
    </section>
  );
}
