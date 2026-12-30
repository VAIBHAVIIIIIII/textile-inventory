"use client";
import { FlowHead } from "../FlowHead";
import { locale } from "@/lib/i18n";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_DEPTH, parseScan } from "@/lib/codes";
import { lookupAction, takeOutAction } from "@/app/actions/scan";
import { mtr } from "@/lib/meters";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconAlert, IconRackOut } from "../icons";
import { PutAway } from "./PutAway";
import { Step } from "../ProgressStep";
import { Cut } from "./Cut";
import type { CutHandlingSettings } from "./CutDisposition";
import { ConnectionNotice, useFloorRequest } from "../ConnectionNotice";

type Picked = { code: string; rack: string | null; leftCm: number; canCut: boolean };
type Next = { code: string; canCut: boolean };
type Mismatch = { code: string; listed: string | null; scanned: string };
type Row = { code: string; rack: string; warning: boolean; at: string };

/** Take-out: scan the roll, then the rack it came from. A wrong rack is caught and logged. */
export function TakeOut({ initialCode, settings, owner }: { initialCode: string; settings: CutHandlingSettings; owner: boolean }) {
  const { lang, t } = useT();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [mismatch, setMismatch] = useState<Mismatch | null>(null);
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [next, setNext] = useState<Next | null>(null);
  const [action, setAction] = useState<"cut" | "move" | null>(null);
  const [moveDone, setMoveDone] = useState(false);
  const [cutSaved, setCutSaved] = useState(false);
  const [cutBusy, setCutBusy] = useState(false);
  const markCutSaved = useCallback(() => setCutSaved(true), []);
  const request = useFloorRequest(setBusy, setBanner);
  const started = useRef(false);

  const err = (text: string, sub?: string) => {
    setBanner({ kind: "error", text, sub });
    beep("error");
  };

  const pick = useCallback(async (raw: string) => {
    const r = await request(() => lookupAction(raw));
    if (!r) return false;
    if (r.type === "error") return err(r.message);
    if (r.type === "rack") return err(t("That is rack {rack}", { rack: r.code }), t("stepRoll"));
    const canCut = r.status !== "DAMAGED" && r.leftCm > 0 && r.code.split("-").length <= MAX_DEPTH;
    const inRack = r.status === "IN_RACK" || (r.status === "DAMAGED" && !!r.rack);
    setNext(null);
    setAction(null);
    setMoveDone(false);
    setCutSaved(false);
    if (!inRack) {
      if (["RECEIVED", "OUT_OF_RACK", "RETURNED", "AT_VADGAON", "DAMAGED"].includes(r.status)) {
        setPicked(null);
        setNext({ code: r.code, canCut });
        setBanner({ kind: "warn", text: t("{code} is already out of a location", { code: r.code }), sub: t("Choose the next action. No take-out was recorded.") });
        return;
      }
      return err(t("{code} is not in a rack right now ({status})", { code: r.code, status: `@st_${r.status}` }));
    }
    setPicked({ code: r.code, rack: r.rack, leftCm: r.leftCm, canCut });
    setBanner({ kind: "ok", text: t("{code}: listed in {rack}", { code: r.code, rack: r.rack }), sub: t("stepRackOut") });
    beep("ok");
  }, [t, request]);

  const finish = (code: string, rack: string, warning: boolean, message: string) => {
    setRows((x) => [{ code, rack, warning, at: new Date().toLocaleTimeString(locale(lang), { hour: "numeric", minute: "2-digit" }) }, ...x]);
    setBanner({ kind: warning ? "warn" : "ok", text: message, sub: t("Choose the next action") });
    beep(warning ? "warn" : "ok");
    setPicked(null);
    setMismatch(null);
    setNext({ code, canCut: picked?.canCut ?? false });
  };

  const onScan = useCallback(async (raw: string) => {
    if (mismatch || next) return false;
    const p = parseScan(raw);
    if (!picked) {
      if (p.type === "rack") return err(t("Scan the roll first"), t("Roll first, then the rack"));
      return pick(raw);
    }
    if (p.type !== "rack") {
      if (p.type === "item") return pick(raw); // changed their mind: a different roll
      return err(p.type === "typo" ? t(p.message) : t("{code} is not a rack code. Rack codes start with K-", { code: raw }), t("stepRackOut"));
    }
    const r = await request(() => takeOutAction(picked.code, p.code), true);
    if (!r) return false;
    if (!r.ok) return err(r.error);
    const res = r.result;
    if (res.ok) return finish(res.code, res.rack, false, res.message);
    setMismatch({ code: res.code, listed: res.listed, scanned: res.scanned });
    setBanner(null);
    beep("error");
  }, [picked, mismatch, next, pick, request, t]);

  const resolve = async (how: "found_here" | "look_again") => {
    if (!mismatch) return;
    const r = await request(() => takeOutAction(mismatch.code, mismatch.scanned, how), true);
    if (!r) return false;
    if (!r.ok) return err(r.error);
    if (r.result.ok) {
      if (how === "look_again") {
        setBanner({ kind: "warn", text: r.result.message, sub: t("Look in {rack}, then scan the roll again", { rack: mismatch.listed }) });
        beep("warn");
        setPicked(null);
        setMismatch(null);
      } else finish(r.result.code, r.result.rack, true, r.result.message);
    }
  };

  useEffect(() => {
    if (started.current || !initialCode) return;
    started.current = true;
    pick(initialCode);
  }, [initialCode, pick]);

  const reset = () => {
    setPicked(null); setMismatch(null); setNext(null); setAction(null); setMoveDone(false); setCutSaved(false); setCutBusy(false); setBanner(null);
  };
  return (
    <div className="space-y-4 flow-workspace">
      <FlowHead icon={<IconRackOut />} title={t("takeOut")} sub={t("takeOutSub")} tone="bg-out" />
      {(mismatch || next) && <ConnectionNotice />}
      {!next && (<>
      <div className="flow-stepper grid grid-cols-2 gap-3">
        <Step n={1} done={!!picked} active={!picked} title={t("stepRoll")} value={picked?.code ?? null} />
        <Step n={2} done={false} active={!!picked} title={t("stepRackOut")} value={picked ? `${picked.rack}?` : null} />
      </div>

      {mismatch ? (
        <div className="space-y-4 rounded-2xl bg-rose-600 p-5 text-white shadow-lg">
          <div className="flex items-center gap-3">
            <IconAlert className="h-12 w-12" />
            <div className="text-xl sm:text-2xl font-bold leading-tight">{t("WRONG RACK")}</div>
          </div>
          <div className="text-xl font-bold leading-snug">
            {t("{code} is listed in {listed}, you scanned {rack}", { code: mismatch.code, listed: mismatch.listed, rack: mismatch.scanned })}
          </div>
          <div className="text-base opacity-90">{t("This has been noted for the owner.")}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <button disabled={busy} onClick={() => resolve("look_again")} className="btn btn-lg border-white bg-white text-rose-700">↩ {t("lookAgain")}</button>
            <button disabled={busy} onClick={() => resolve("found_here")} className="btn btn-lg border-white bg-transparent text-white">✓ {t("foundHere")} ({mismatch.scanned})</button>
          </div>
        </div>
      ) : (
        <ScanBox
          prompt={picked ? t("stepRackOut") : t("stepRoll")}
          sub={picked ? t("{code} · {m} · listed in {rack}", { code: picked.code, m: mtr(picked.leftCm), rack: picked.rack }) : undefined}
          onScan={onScan}
          busy={busy}
          tone="bg-out"
          pickLocation={!!picked}
          manualScope="takeOut"
        />
      )}
      </>)}
      <Banner state={banner} />

      {next && (
        <div className="space-y-3">
          <div className="card card-pad animate-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">{moveDone ? t("Move completed for {code}", { code: next.code }) : cutSaved ? t("Cut recorded. Handle the resulting pieces below.") : t("What next for {code}?", { code: next.code })}</div>
              {!cutSaved && <button className="btn btn-sm" disabled={cutBusy} onClick={reset}>{t("Take out next roll")}</button>}
            </div>
            {!moveDone && !cutSaved && <div className="action-choice-group mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {next.canCut && <button type="button" disabled={cutBusy} aria-pressed={action === "cut"} onClick={() => setAction("cut")} className={`btn btn-lg border-cut bg-cut text-white hover:brightness-95 ${action === "cut" ? "ring-4 ring-amber-300" : ""}`}>{t("cut")}</button>}
              <button type="button" disabled={cutBusy} aria-pressed={action === "move"} onClick={() => setAction("move")} className={`btn btn-lg border-mov bg-mov text-white hover:brightness-95 ${action === "move" ? "ring-4 ring-amber-300" : ""}`}>{t("move")}</button>
              <Link href={`/scan?code=${next.code}`} className="btn btn-lg">{t("More")}</Link>
              <button type="button" disabled={cutBusy} onClick={reset} className="btn btn-lg">{t("Keep out for now")}</button>
            </div>}
          </div>
          {action === "cut" && <Cut key={next.code} initialCode={next.code} fixedCode={next.code} settings={settings} owner={owner} onCutSaved={markCutSaved} onFinish={reset} onBusy={setCutBusy} />}
          {action === "move" && <PutAway key={next.code} initialRack="" initialCode={next.code} fixedCode={next.code} move onPlaced={() => setMoveDone(true)} />}
        </div>
      )}
      {rows.length > 0 && (
        <div className="card overflow-x-auto flow-history">
          <table className="tbl">
            <thead><tr><th>{t("code")}</th><th>{t("From rack")}</th><th>{t("Check")}</th><th>{t("Time")}</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.code}-${i}`}>
                  <td><Link href={`/item/${r.code}`} className="code text-brand hover:underline">{r.code}</Link></td>
                  <td className="code">{r.rack}</td>
                  <td>{r.warning ? <span className="pill bg-amber-100 text-amber-900">{t("⚠ Rack did not match")}</span> : <span className="pill bg-emerald-100 text-emerald-900">{t("✓ Rack matched")}</span>}</td>
                  <td className="text-slate-500">{r.at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!cutSaved && <div className="flex gap-3">
        <button className="btn" disabled={busy || cutBusy} onClick={reset}>{t("startAgain")}</button>
        <Link href="/" className="btn">{t("done")}</Link>
      </div>}
    </div>
  );
}
