"use client";
import { FlowHead } from "../FlowHead";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Destination } from "@/lib/settings";
import { pieceInfo, sendAction } from "@/app/actions/scan";
import { mtr } from "@/lib/meters";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { useFloorRequest } from "../ConnectionNotice";
import { IconTruck, IconX, IconRackIn } from "../icons";

type Piece = { code: string; kind: string; leftCm: number; rack: string | null; status: string; suiting: boolean };
const SENDABLE = ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "RETURNED"];

/** Send: scan one or many pieces, choose where they go and write the reference. */
export function Send({ initialCode, destinations, platforms, dispatchTypes }: { initialCode: string; destinations: Destination[]; platforms: string[]; dispatchTypes: string[] }) {
  const { t } = useT();
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [dest, setDest] = useState<Destination | null>(null);
  const [platform, setPlatform] = useState<string>("");
  const [ref, setRef] = useState("");
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const request = useFloorRequest(setBusy, setBanner);
  const [sent, setSent] = useState<{ codes: string[]; destination: string } | null>(null);
  const started = useRef(false);

  const add = useCallback(async (raw: string) => {
    setSent(null);
    const r = await request(() => pieceInfo(raw));
    if (!r) return false;
    if (r.type === "error") { setBanner({ kind: "error", text: r.message }); beep("error"); return; }
    if (r.type === "rack") { setBanner({ kind: "error", text: `That is rack ${r.code}`, sub: t("stepPiece") }); beep("error"); return; }
    if (!SENDABLE.includes(r.status)) {
      setBanner({ kind: "error", text: t("{code} can't be sent: {status}", { code: r.code, status: `@st_${r.status}` }) });
      beep("error");
      return;
    }
    let dup = false;
    setPieces((x) => {
      if (x.some((p) => p.code === r.code)) { dup = true; return x; }
      return [...x, { code: r.code, kind: r.kind, leftCm: r.leftCm, rack: r.rack, status: r.status, suiting: r.kind === "SUITING" }];
    });
    if (dup) { setBanner({ kind: "warn", text: t("{code} is already on the list", { code: r.code }) }); beep("warn"); return; }
    setBanner({ kind: "ok", text: t("{code} added · {m}", { code: r.code, m: mtr(r.leftCm) }), sub: r.rack ? t("It is still listed in rack {rack}. Sending takes it off the rack", { rack: r.rack }) : undefined });
    beep(r.rack ? "warn" : "ok");
  }, [t, request]);

  useEffect(() => {
    if (started.current || !initialCode) return;
    started.current = true;
    add(initialCode);
  }, [initialCode, add]);

  const total = pieces.reduce((a, p) => a + p.leftCm, 0);
  const needsRef = dest?.refRequired && !ref.trim();
  const needsPlatform = (dest?.key === "online" || (dest?.key === "dispatch" && dispatchTypes.length > 0)) && !platform;
  const hasSuiting = pieces.some((p) => p.suiting);
  const ready = pieces.length > 0 && dest && !needsRef && !needsPlatform && !busy;

  const confirm = async () => {
    if (!ready) return;
    const r = await request(() => sendAction({ codes: pieces.map((p) => p.code), destination: dest!.key, reference: ref, platform: platform || null }), true);
    if (!r) return false;
    if (!r.ok) { setBanner({ kind: "error", text: r.error }); beep("error"); return; }
    beep("ok");
    setSent({ codes: r.codes, destination: r.destination });
    setPieces([]);
    setDest(null);
    setRef("");
    setPlatform("");
    setBanner(null);
  };

  const dLabel = (d: Destination) => t(d.label);

  return (
    <div className="space-y-4 flow-workspace">
      <FlowHead icon={<IconTruck />} title={t("send")} sub={t("sendSub")} tone="bg-send" />

      {sent && (
        <div className="rounded-2xl bg-emerald-600 p-5 text-white shadow-lg">
          <div className="text-lg font-bold tracking-widest opacity-90">{t("✓ SENT")}</div>
          <div className="text-xl sm:text-2xl font-bold">{t(sent.codes.length === 1 ? "{n} piece sent to {dest}" : "{n} pieces sent to {dest}", { n: sent.codes.length, dest: t(sent.destination) })}</div>
          <div className="mt-2 font-mono text-lg font-bold">{sent.codes.join("  ")}</div>
        </div>
      )}

      <ScanBox prompt={pieces.length ? "Scan the next piece" : t("stepPiece")} sub={t("Scan every piece that is going together")} onScan={add} busy={busy} tone="bg-send" manualScope="send" />
      <Banner state={banner} />

      {pieces.length > 0 && (
        <section className="card overflow-x-auto flow-history">
          <div className="flex items-center justify-between px-4 pt-4">
            <h2>{t("piecesScanned")}: {pieces.length}</h2>
            <div className="text-xl font-bold">{mtr(total)}</div>
          </div>
          <table className="tbl mt-2">
            <thead><tr><th>{t("code")}</th><th>{t("kind")}</th><th className="num">{t("meters")}</th><th>{t("rack")}</th><th></th></tr></thead>
            <tbody>
              {pieces.map((p) => (
                <tr key={p.code}>
                  <td className="code text-lg">{p.code}</td>
                  <td>{t(`k_${p.kind}`)}</td>
                  <td className="num text-lg font-bold">{mtr(p.leftCm)}</td>
                  <td className="code">{p.rack ?? "—"}</td>
                  <td className="text-right">
                    <button onClick={() => setPieces((x) => x.filter((y) => y.code !== p.code))} className="btn btn-sm" aria-label={`Remove ${p.code}`}><IconX className="h-5 w-5" /> {t("Remove")}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {pieces.length > 0 && (
        <section className="card card-pad space-y-4">
          <h2>{t("whereGoing")}</h2>
          <p className="text-sm text-slate-500">{t("To a customer? Use Dispatch: it keeps the customer, invoice and packing list.")} <a href="/dispatch" className="font-semibold text-brand underline">{t("Dispatch")}</a></p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {destinations.filter((d) => d.key !== "dispatch").map((d) => {
              const off = hasSuiting && !d.suiting;
              return (
                <button key={d.key} disabled={off} onClick={() => { if (dest?.key !== d.key) setPlatform(""); setDest(d); }} className={`choice ${dest?.key === d.key ? "choice-on" : ""} ${off ? "opacity-30" : ""}`}>
                  {dLabel(d)}
                </button>
              );
            })}
            <Link href={`/put-away?code=${pieces[0].code}`} className="choice text-base">
              <IconRackIn className="h-6 w-6" />{t("d_storage")}
            </Link>
          </div>

          {dest?.key === "online" && (
            <div>
              <div className="label">{t("Which site?")}</div>
              <div className="grid grid-cols-3 gap-3">
                {platforms.map((p) => (
                  <button key={p} onClick={() => setPlatform(p)} className={`choice min-h-14 ${platform === p ? "choice-on" : ""}`}>{t(p)}</button>
                ))}
              </div>
            </div>
          )}

          {dest?.key === "dispatch" && dispatchTypes.length > 0 && (
            <div>
              <div className="label">{t("dispatchType")} *</div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {dispatchTypes.map((p) => (
                  <button key={p} onClick={() => setPlatform(p)} className={`choice min-h-14 text-base ${platform === p ? "choice-on" : ""}`}>{p}</button>
                ))}
              </div>
            </div>
          )}

          {dest && (
            <label className="block">
              <span className="label">{dest.refLabel}{dest.refRequired ? " *" : ""}</span>
              <input value={ref} onChange={(e) => setRef(e.target.value)} className="input text-xl" placeholder={t(dest.refLabel)} />
            </label>
          )}

          <button onClick={confirm} disabled={!ready} className="btn btn-lg btn-go w-full text-xl sm:text-2xl">
            ➜ {dest ? t(pieces.length === 1 ? "Send {n} piece to {dest}" : "Send {n} pieces to {dest}", { n: pieces.length, dest: dLabel(dest) }) : t(pieces.length === 1 ? "Send {n} piece" : "Send {n} pieces", { n: pieces.length })}
          </button>
          {dest && needsPlatform && <div className="text-base font-bold text-ret">{dest.key === "online" ? t("Choose the site first") : t("Choose the dispatch type first")}</div>}
          {dest && needsRef && <div className="text-base font-bold text-ret">{t("Fill in first: {what}", { what: `@${dest.refLabel}` })}</div>}
        </section>
      )}
    </div>
  );
}
