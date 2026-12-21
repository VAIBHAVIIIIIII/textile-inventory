"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { pieceInfo, returnAction } from "@/app/actions/scan";
import { mtr, toCm } from "@/lib/meters";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconRackIn, IconReturn } from "../icons";

type Piece = { code: string; kind: string; leftCm: number; destination: string | null };
type Cond = "good" | "damaged" | "short";

/** Return: scan the piece that came back, say why and what condition it's in. */
export function ReturnFlow({ initialCode, reasons }: { initialCode: string; reasons: string[] }) {
  const { t } = useT();
  const [piece, setPiece] = useState<Piece | null>(null);
  const [reason, setReason] = useState("");
  const [cond, setCond] = useState<Cond | null>(null);
  const [back, setBack] = useState("");
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ code: string; condition: Cond; leftCm: number; lossCm: number } | null>(null);
  const started = useRef(false);

  const scan = useCallback(async (raw: string) => {
    setDone(null);
    setBusy(true);
    const r = await pieceInfo(raw);
    setBusy(false);
    if (r.type === "error") { setBanner({ kind: "error", text: r.message }); beep("error"); return; }
    if (r.type === "rack") { setBanner({ kind: "error", text: `That is rack ${r.code}`, sub: t("stepPiece") }); beep("error"); return; }
    if (r.status !== "SENT") { setBanner({ kind: "error", text: t("{code} was not sent out", { code: r.code }), sub: t(`st_${r.status}`) }); beep("error"); return; }
    setPiece({ code: r.code, kind: r.kind, leftCm: r.leftCm, destination: r.destination });
    setReason("");
    setCond(null);
    setBack("");
    setBanner(null);
    beep("ok");
  }, [t]);

  useEffect(() => {
    if (started.current || !initialCode) return;
    started.current = true;
    scan(initialCode);
  }, [initialCode, scan]);

  const backCm = toCm(back);
  const ready = piece && reason && cond && (cond !== "short" || (backCm !== null && backCm > 0 && backCm < piece.leftCm)) && !busy;

  const confirm = async () => {
    if (!ready) return;
    setBusy(true);
    const r = await returnAction({ code: piece!.code, reason, condition: cond!, returnedCm: cond === "short" ? backCm : null });
    setBusy(false);
    if (!r.ok) { setBanner({ kind: "error", text: r.error }); beep("error"); return; }
    beep(cond === "good" ? "ok" : "warn");
    setDone({ code: r.code, condition: r.condition, leftCm: r.leftCm, lossCm: r.lossCm });
    setPiece(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-3xl bg-ret px-4 py-3 text-white">
        <IconReturn className="h-10 w-10" />
        <div><h1>{t("returnPiece")}</h1><div className="text-base font-semibold opacity-90">{t("returnSub")}</div></div>
      </div>

      {done && (
        <div className={`space-y-3 rounded-3xl p-5 shadow-lg ${done.condition === "damaged" ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>
          <div className="text-lg font-extrabold tracking-widest opacity-90">{t("✓ RETURN SAVED")}</div>
          <div className="text-2xl font-extrabold">{t("{code} is back · {m}", { code: done.code, m: mtr(done.leftCm) })}</div>
          {done.lossCm > 0 && <div className="text-lg font-bold">{t("Short by {m} (noted for the owner)", { m: mtr(done.lossCm) })}</div>}
          {done.condition === "damaged" ? (
            <div className="text-xl font-bold">{t("Marked damaged. Keep it apart from good stock.")}</div>
          ) : (
            <Link href={`/put-away?code=${done.code}`} className="btn btn-lg border-white bg-white text-emerald-800"><IconRackIn /> {t("Now put it in a rack")}</Link>
          )}
        </div>
      )}

      <ScanBox prompt={t("stepPiece")} onScan={scan} busy={busy} tone="bg-ret" autoFocus={!piece} />
      <Banner state={banner} />

      {piece && (
        <section className="card card-pad space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="code text-3xl">{piece.code}</span>
            <span className="text-lg font-bold">{t(`k_${piece.kind}`)} · {mtr(piece.leftCm)}</span>
            {piece.destination && <span className="pill bg-slate-800 text-white">{t("Sent to {dest}", { dest: `@d_${piece.destination}` })}</span>}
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
              <button onClick={() => setCond("good")} className={`choice ${cond === "good" ? "border-emerald-600 bg-emerald-600 text-white" : ""}`}><span className="text-2xl">✓</span>{t("good")}</button>
              <button onClick={() => setCond("damaged")} className={`choice ${cond === "damaged" ? "border-rose-600 bg-rose-600 text-white" : ""}`}><span className="text-2xl">✕</span>{t("damaged")}</button>
              <button onClick={() => setCond("short")} className={`choice ${cond === "short" ? "border-amber-500 bg-amber-400 text-amber-950" : ""}`}><span className="text-2xl">−</span>{t("short")}</button>
            </div>
          </div>

          {cond === "short" && (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-lg font-bold">{t("Meters that came back:")}</span>
              <input value={back} onChange={(e) => setBack(e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className="w-40 rounded-2xl border-[3px] border-ink px-4 py-3 text-right font-mono text-3xl font-extrabold" />
              <span className="text-2xl font-extrabold">m</span>
              <span className="text-lg">{t("went out with {m}", { m: mtr(piece.leftCm) })}</span>
            </div>
          )}

          <button onClick={confirm} disabled={!ready} className="btn btn-lg btn-go w-full text-2xl">{t("↩ Save return")}</button>
        </section>
      )}
    </div>
  );
}
