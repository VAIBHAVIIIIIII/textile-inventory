"use client";
import { FlowHead } from "../FlowHead";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { locationChoicesAction, pieceInfo, returnAction } from "@/app/actions/scan";
import { mtr, toCm } from "@/lib/meters";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { useFloorRequest } from "../ConnectionNotice";
import { IconRackIn, IconReturn } from "../icons";

type Piece = { code: string; kind: string; leftCm: number; destination: string | null; destLabel: string };
type Cond = "good" | "damaged" | "short";

/** Return: scan the piece that came back, say why and what condition it's in. */
export function ReturnFlow({ initialCode, reasons }: { initialCode: string; reasons: string[] }) {
  const { t } = useT();
  const [piece, setPiece] = useState<Piece | null>(null);
  const [reason, setReason] = useState("");
  const [cond, setCond] = useState<Cond | null>(null);
  const [back, setBack] = useState("");
  const [locs, setLocs] = useState<{ value: string; label: string; open: boolean }[]>([]);
  const [place, setPlace] = useState("");
  const [manualPlace, setManualPlace] = useState("");
  useEffect(() => {
    locationChoicesAction().then((l) => {
      const list = l.map((x) => ({ ...x, open: /OPEN/.test(x.value) }));
      setLocs(list);
      setPlace((p) => p || list.find((x) => x.open)?.value || "");
    }).catch(() => {});
  }, []);
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const request = useFloorRequest(setBusy, setBanner);
  const [done, setDone] = useState<{ code: string; condition: Cond; leftCm: number; lossCm: number; placed: string | null } | null>(null);
  const started = useRef(false);

  const scan = useCallback(async (raw: string) => {
    setDone(null);
    const r = await request(() => pieceInfo(raw));
    if (!r) return false;
    if (r.type === "error") { setBanner({ kind: "error", text: r.message }); beep("error"); return; }
    if (r.type === "rack") { setBanner({ kind: "error", text: `That is rack ${r.code}`, sub: t("stepPiece") }); beep("error"); return; }
    if (r.status !== "SENT") { setBanner({ kind: "error", text: t("{code} was not sent out", { code: r.code }), sub: t(`st_${r.status}`) }); beep("error"); return; }
    setPiece({ code: r.code, kind: r.kind, leftCm: r.leftCm, destination: r.destination, destLabel: r.destLabel });
    setReason("");
    setCond(null);
    setBack("");
    setBanner(null);
    beep("ok");
  }, [t, request]);

  useEffect(() => {
    if (started.current || !initialCode) return;
    started.current = true;
    scan(initialCode);
  }, [initialCode, scan]);

  const backCm = toCm(back);
  const ready = piece && reason && cond && (cond !== "short" || (backCm !== null && backCm > 0 && backCm < piece.leftCm)) && !busy;

  const confirm = async () => {
    if (!ready) return;
    const r = await request(() => returnAction({ code: piece!.code, reason, condition: cond!, returnedCm: cond === "short" ? backCm : null, placeTo: manualPlace.trim().toUpperCase() || place || null }), true);
    if (!r) return false;
    if (!r.ok) { setBanner({ kind: "error", text: r.error }); beep("error"); return; }
    beep(cond === "good" ? "ok" : "warn");
    setDone({ code: r.code, condition: r.condition, leftCm: r.leftCm, lossCm: r.lossCm, placed: r.placed ?? null });
    setPiece(null);
  };

  return (
    <div className="space-y-4">
      <FlowHead icon={<IconReturn />} title={t("returnPiece")} sub={t("returnSub")} tone="bg-ret" />

      {done && (
        <div className={`space-y-3 rounded-2xl p-5 shadow-lg ${done.condition === "damaged" ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>
          <div className="text-lg font-bold tracking-widest opacity-90">{t("✓ RETURN SAVED")}</div>
          <div className="text-xl sm:text-2xl font-bold">{t("{code} is back · {m}", { code: done.code, m: mtr(done.leftCm) })}</div>
          {done.lossCm > 0 && <div className="text-lg font-bold">{t("Short by {m} (noted for the owner)", { m: mtr(done.lossCm) })}</div>}
          {done.placed === "discard" ? (
            <div className="text-base font-bold">{t("Discarded. It is out of stock.")}</div>
          ) : done.placed ? (
            <div className="text-base font-bold">{t("Put in {rack}", { rack: done.placed })}{done.condition === "damaged" ? ` · ${t("marked damaged")}` : ""}</div>
          ) : (
            <Link href={`/put-away?code=${done.code}`} className="btn border-white bg-white text-emerald-800"><IconRackIn /> {t("Now put it in a location")}</Link>
          )}
        </div>
      )}

      <ScanBox prompt={t("stepPiece")} onScan={scan} busy={busy} tone="bg-ret" autoFocus={!piece} manualScope="return" />
      <Banner state={banner} />

      {piece && (
        <section className="card card-pad space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="code text-2xl sm:text-3xl">{piece.code}</span>
            <span className="text-lg font-bold">{t(`k_${piece.kind}`)} · {mtr(piece.leftCm)}</span>
            {piece.destination && <span className="pill bg-slate-800 text-white">{t("Sent to {dest}", { dest: t(piece.destLabel) })}</span>}
          </div>

          <div>
            <h2 className="mb-2">1. {t("why")}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {reasons.map((r) => (
                <button key={r} onClick={() => setReason(r)} className={`choice min-h-14 text-base ${reason === r ? "choice-on" : ""}`}>{t(r)}</button>
              ))}
            </div>
          </div>

          <div>
            <h2 className="mb-2">2. {t("condition")}</h2>
            <div className="grid grid-cols-3 gap-3">
              <button onClick={() => setCond("good")} className={`choice ${cond === "good" ? "border-emerald-600 bg-emerald-600 text-white" : ""}`}><span className="text-xl sm:text-2xl">✓</span>{t("good")}</button>
              <button onClick={() => setCond("damaged")} className={`choice ${cond === "damaged" ? "border-rose-600 bg-rose-600 text-white" : ""}`}><span className="text-xl sm:text-2xl">✕</span>{t("damaged")}</button>
              <button onClick={() => setCond("short")} className={`choice ${cond === "short" ? "border-amber-500 bg-amber-400 text-amber-950" : ""}`}><span className="text-xl sm:text-2xl">−</span>{t("short")}</button>
            </div>
          </div>

          {cond === "short" && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-lg font-bold">{t("Meters that came back:")}</span>
              <input value={back} onChange={(e) => setBack(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className="w-40 rounded-2xl border-2 border-ink px-4 py-3 text-right font-mono text-2xl sm:text-3xl font-bold" />
              <span className="text-xl sm:text-2xl font-bold">m</span>
              <span className="text-lg">{t("went out with {m}", { m: mtr(piece.leftCm) })}</span>
            </div>
          )}

          <div>
            <h2 className="mb-2 text-base font-bold">3. {t("Where does it go now?")}</h2>
            <select aria-label={t("Location")} value={manualPlace ? "" : place} onChange={(e) => { setPlace(e.target.value); setManualPlace(""); }} className="input input-sm max-w-sm">
              {locs.filter((l) => l.open).map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              <option value="discard">{t("Discard (damaged or leftover)")}</option>
              <optgroup label="Racks">
                {locs.filter((l) => !l.open).map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
              </optgroup>
              <option value="">{t("Decide later")}</option>
            </select>
            <label className="mt-2 block max-w-sm">
              <span className="label">{t("Or type the location code")}</span>
              <input className="input input-sm font-mono uppercase" value={manualPlace} onChange={(e) => { setManualPlace(e.target.value); setPlace(""); }} placeholder="K-01" />
            </label>
          </div>

          <button onClick={confirm} disabled={!ready} className="btn btn-lg btn-go w-full">{t("↩ Save return")}</button>
        </section>
      )}
    </div>
  );
}
