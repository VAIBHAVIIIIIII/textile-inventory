"use client";
import { FlowHead } from "../FlowHead";
import { locale } from "@/lib/i18n";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseScan } from "@/lib/codes";
import { lookupAction, putAwayAction } from "@/app/actions/scan";
import type { ScanResult } from "@/lib/services/tracking";
import { mtr } from "@/lib/meters";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { FormPick, type FormKind } from "../FormPick";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconMove, IconRackIn } from "../icons";
import { useFloorRequest } from "../ConnectionNotice";

type Row = { code: string; rack: string; moved: string | null; at: string };
type Piece = Extract<ScanResult, { type: "item" }>;

/**
 * In: scan the roll first, then the location (the client, Dec 26). Before it goes in, say how it
 * is stored: roll, lump or book fold. A roll already in another location is moved (and logged).
 */
export function PutAway({ initialRack, initialCode, move, fixedCode, onPlaced }: { initialRack: string; initialCode: string; move: boolean; fixedCode?: string; onPlaced?: () => void }) {
  const { lang, t } = useT();
  const [piece, setPiece] = useState<Piece | null>(null);
  const [form, setForm] = useState<FormKind | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [takeOutFirst, setTakeOutFirst] = useState<string | null>(null);
  const request = useFloorRequest(setBusy, setBanner);
  const started = useRef(false);

  const pick = useCallback(async (raw: string) => {
    const r = await request(() => lookupAction(raw));
    if (!r) return false;
    if (r.type !== "item") {
      setBanner({ kind: "error", text: r.type === "error" ? r.message : t("Scan the roll first, then the location") });
      beep("error");
      return;
    }
    setTakeOutFirst(null);
    if (r.rack && ["IN_RACK", "DAMAGED"].includes(r.status)) {
      setPiece(null);
      setTakeOutFirst(fixedCode ? null : r.code);
      setBanner({ kind: "warn", text: t("{code} is already in {rack}", { code: r.code, rack: r.rack }), sub: t("Use Take out first if you want to move this piece.") });
      return false;
    }
    if (fixedCode && ["SENT", "FINISHED"].includes(r.status)) {
      setPiece(null);
      setBanner({ kind: "warn", text: t("{code} cannot be moved now ({status})", { code: r.code, status: `@st_${r.status}` }) });
      return false;
    }
    setPiece(r);
    setForm(r.kind === "ROLL" || r.kind === "TAGA" || r.kind === "THAAN" ? r.kind : null);
    setBanner(null);
    beep("ok");
  }, [t, request, fixedCode]);

  const place = useCallback(async (rackCode: string) => {
    if (!piece) return;
    const r = await request(() => putAwayAction(rackCode, piece.code, piece.kind === "SUITING" || piece.kind === "CUT" ? null : form, !!fixedCode), true);
    if (!r) return false;
    if (!r.ok) {
      setBanner({ kind: "error", text: r.error });
      beep("error");
      return;
    }
    setBanner({ kind: "ok", text: r.message, sub: fixedCode ? t("Choose the next action") : t("Scan the next roll") });
    beep("ok");
    setPiece(null);
    if (fixedCode) { setCompleted(true); onPlaced?.(); }
    if (r.already) return;
    setRows((x) => [{ code: r.code, rack: r.rack, moved: r.moved, at: new Date().toLocaleTimeString(locale(lang), { hour: "numeric", minute: "2-digit" }) }, ...x]);
  }, [piece, form, lang, t, request, fixedCode, onPlaced]);

  const onScan = useCallback(
    async (raw: string) => {
      const p = parseScan(raw);
      if (p.type === "rack") {
        if (!piece) {
          setBanner({ kind: "warn", text: t("Scan the roll first, then the location") });
          beep("warn");
          return;
        }
        return place(p.code);
      }
      if (fixedCode) {
        setBanner({ kind: "warn", text: t("Scan or choose the location") });
        return false;
      }
      if (p.type === "typo" && !/^\d/.test(raw.trim())) {
        setBanner({ kind: "error", text: t(p.message) });
        beep("error");
        return;
      }
      return pick(raw);
    },
    [piece, place, pick, fixedCode, t],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      if (initialCode) await pick(initialCode);
      if (initialRack && !initialCode) setBanner({ kind: "warn", text: t("Scan the roll first, then the location") });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tone = move ? "bg-mov" : "bg-put";
  const askForm = piece && piece.kind !== "SUITING" && piece.kind !== "CUT";

  return (
    <div className={`space-y-3 ${fixedCode ? "" : "flow-workspace"}`}>
      <FlowHead icon={move ? <IconMove /> : <IconRackIn />} title={t(move ? "move" : "putAway")} sub={t("Roll first, then the location")} tone={tone} />

      {!completed && <>
      <div className="grid grid-cols-2 gap-2">
        <Step n={1} done={!!piece} active={!piece} title={t("Scan the roll")} value={piece?.code ?? null} />
        <Step n={2} done={false} active={!!piece} title={t("Then the location")} value={piece ? (piece.rack ? t("now in {rack}", { rack: piece.rack }) : null) : null} />
      </div>

      {(!fixedCode || piece) && <ScanBox prompt={piece ? t("Scan or choose the location") : t("Scan the roll")} sub={piece ? t("{code} · {m}", { code: piece.rollNo ? `${piece.code} · ${t("roll no.")} ${piece.rollNo}` : piece.code, m: mtr(piece.leftCm) }) : t("Code or our roll no.")} onScan={onScan} busy={busy} tone={tone} pickLocation={!!piece} manualScope="putAway" />}
      {fixedCode && !piece && !busy && <button className="btn btn-sm" onClick={() => pick(fixedCode)}>{t("Retry lookup")}</button>}

      {askForm && (
        <div className="card card-pad animate-in">
          <FormPick value={form} onChange={setForm} label={t("How is it stored?")} />
        </div>
      )}
      </>}
      <Banner state={banner} />
      {takeOutFirst && <Link className="btn btn-lg bg-out border-out text-white" href={`/take-out?code=${takeOutFirst}`}>{t("takeOut")}</Link>}

      {rows.length > 0 && (
        <div className="card overflow-x-auto flow-history">
          <table className="tbl">
            <thead><tr><th>#</th><th>{t("code")}</th><th>{t("Location")}</th><th>{t("What happened")}</th><th>{t("Time")}</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.code}-${i}`}>
                  <td className="num text-slate-500">{rows.length - i}</td>
                  <td><Link href={`/item/${r.code}`} className="code text-brand hover:underline">{r.code}</Link></td>
                  <td className="code">{r.rack}</td>
                  <td>{r.moved ? <span className="pill bg-cyan-100 text-cyan-900">{t("Moved from {rack}", { rack: r.moved })}</span> : <span className="pill bg-emerald-100 text-emerald-900">{t("Placed")}</span>}</td>
                  <td className="text-slate-500">{r.at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!fixedCode && <div className="flex gap-2">
        <button className="btn btn-sm" onClick={() => { setPiece(null); setTakeOutFirst(null); setBanner(null); }}>{t("startAgain")}</button>
        <Link href="/" className="btn btn-sm">{t("done")}</Link>
      </div>}
    </div>
  );
}

export function Step({ n, title, value, done, active }: { n: number; title: string; value: string | null; done: boolean; active: boolean }) {
  return (
    <div className={`rounded-xl border bg-white p-2.5 shadow-sm transition-all duration-200 ${done ? "border-emerald-300 bg-emerald-50/60" : active ? "border-slate-300 ring-4 ring-slate-900/5" : "border-slate-200 opacity-60"}`}>
      <div className="flex items-center gap-2">
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${done ? "bg-emerald-600 text-white" : active ? "bg-ink text-white" : "bg-slate-200 text-slate-600"}`}>{done ? "✓" : n}</span>
        <span className="text-sm font-semibold leading-tight">{title}</span>
      </div>
      <div className="mt-1 min-h-6 truncate font-mono text-base font-semibold">{value ?? <span className="text-slate-300">—</span>}</div>
    </div>
  );
}
