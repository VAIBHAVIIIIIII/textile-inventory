"use client";
import { FlowHead } from "../FlowHead";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cutAction, findRollsToCut } from "@/app/actions/scan";
import { m, mtr, toCm } from "@/lib/meters";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconPrinter, IconScissors } from "../icons";
import { FormPick, type FormKind } from "../FormPick";
import { useFloorRequest } from "../ConnectionNotice";
import { CutDisposition, type CutHandlingSettings, type FollowThrough } from "./CutDisposition";
import type { ItemKind } from "@prisma/client";

type Roll = Awaited<ReturnType<typeof findRollsToCut>>[number];
type Kind = "ROLL" | "TAGA" | "THAAN" | "CUT";
type Done = { code: string; rollNo: string | null; kind: ItemKind; parent: string; leftCm: number; finished: boolean; parentInRack: string | null; cm: number };

/**
 * Cutting: find the roll (scan it, or scan its rack to list every roll in that rack; the owner can
 * also type the mill's material no.),
 * choose what you're making and how many meters. The new piece gets its own code and label.
 */
export function Cut({ initialCode, settings, owner, fixedCode, onCutSaved, onFinish, onBusy }: { initialCode: string; settings: CutHandlingSettings; owner: boolean; fixedCode?: string; onCutSaved?: () => void; onFinish?: () => void; onBusy?: (busy: boolean) => void }) {
  const { t } = useT();
  const [list, setList] = useState<Roll[] | null>(null);
  const [roll, setRoll] = useState<Roll | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [meters, setMeters] = useState("");
  const [leftForm, setLeftForm] = useState<FormKind | null>(null);
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [resolved, setResolved] = useState<Record<string, FollowThrough>>({});
  const [handlingBusy, setHandlingBusy] = useState<Record<string, boolean>>({});
  const cutting = useRef(false);
  const [cutOnce, setCutOnce] = useState(false);
  const setResolution = useCallback((code: string, result: FollowThrough | null) => setResolved((prev) => {
    if (prev[code] === result || (!result && !prev[code])) return prev;
    const next = { ...prev };
    if (result) next[code] = result; else delete next[code];
    return next;
  }), []);
  const setPieceBusy = useCallback((code: string, active: boolean) => setHandlingBusy((prev) => prev[code] === active ? prev : { ...prev, [code]: active }), []);
  const anyBusy = busy || Object.values(handlingBusy).some(Boolean);
  useEffect(() => { onBusy?.(anyBusy); return () => onBusy?.(false); }, [anyBusy, onBusy]);
  const request = useFloorRequest(setBusy, setBanner);
  const started = useRef(false);
  const metersRef = useRef<HTMLInputElement>(null);

  const search = useCallback(async (q: string) => {
    const result = await request(() => findRollsToCut(q));
    if (!result) return false;
    if (fixedCode && result.some((r) => r.code === fixedCode && r.rack)) {
      setRoll(null); setList(null);
      setBanner({ kind: "warn", text: t("{code} is already in a location. Use Take out first.", { code: fixedCode }) });
      return false;
    }
    const rows = fixedCode ? result.filter((r) => r.code === fixedCode && r.status !== "IN_RACK" && !r.rack) : result;
    setDone(null);
    if (!rows.length) {
      setList(null);
      setRoll(null);
      setBanner({ kind: "error", text: t("Nothing to cut found for {code}", { code: q }), sub: t("Scan our roll label or the rack label. The roll may be used up or sent") });
      beep("error");
      return;
    }
    setBanner(null);
    beep("ok");
    setList(rows);
    // A scanned roll code picks itself.
    const exact = rows.find((r) => r.code === q.trim().toUpperCase());
    const chosen = exact ?? rows.find((r) => r.rollNo === q.trim().toUpperCase()) ?? (rows.length === 1 ? rows[0] : null);
    setRoll(chosen);
    setLeftForm(chosen && ["ROLL", "TAGA", "THAAN"].includes(chosen.kind) ? (chosen.kind as FormKind) : null);
    setKind(null);
    setMeters("");
  }, [fixedCode, request, t]);

  useEffect(() => {
    if (started.current || !initialCode) return;
    started.current = true;
    search(initialCode);
  }, [initialCode, search]);

  useEffect(() => {
    if (kind) metersRef.current?.focus();
  }, [kind]);

  const cm = toCm(meters);
  const tooMuch = roll && cm !== null && cm > roll.leftCm;
  const canGo = roll && kind && cm !== null && cm > 0 && !tooMuch && !busy;
  // What the new piece is: roll, lump, book fold or small length (the client's four forms).
  const kinds: Kind[] = ["ROLL", "TAGA", "THAAN", "CUT"];

  const confirm = async () => {
    if (!canGo || cutting.current) return;
    cutting.current = true;
    const r = await request(() => cutAction({ parentCode: roll!.code, kind: kind!, cm: cm!, requireOut: !!fixedCode, leftForm: roll!.kind === "SUITING" || roll!.kind === "CUT" ? null : leftForm }), true);
    cutting.current = false;
    if (!r) return false;
    if (!r.ok) {
      setBanner({ kind: "error", text: r.error });
      beep("error");
      return;
    }
    beep("ok");
    setBanner(null);
    setCutOnce(true);
    setResolved({});
    setHandlingBusy({});
    setDone({ code: r.code, rollNo: r.rollNo ?? null, kind: r.kind, parent: r.parent, leftCm: r.leftCm, finished: r.finished, parentInRack: r.parentInRack, cm: cm! });
    onCutSaved?.();
  };

  const again = () => {
    const parent = done?.parent;
    setDone(null);
    setKind(null);
    setMeters("");
    if (parent) search(parent);
  };

  if (done) {
    const allHandled = !!resolved[done.code] && (done.finished || !!resolved[done.parent]);
    const canCutMore = !done.finished && !!resolved[done.code] &&
      (!resolved[done.parent] || resolved[done.parent] === "deferred");
    const labels = [done.code, ...(!done.finished ? [done.parent] : [])];
    return (
      <div className="space-y-4">
        <Head />
        <div className="animate-in space-y-3 rounded-2xl bg-emerald-600 p-4 text-white shadow-lg">
          <div className="text-xs font-bold tracking-widest opacity-90">{t("Cut recorded")}</div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="code text-3xl sm:text-4xl">{done.code}</div>
              <div className="text-base font-semibold">{t(`k_${done.kind}`)} · {t("{m} cut from {code}", { m: mtr(done.cm), code: done.parent })}{done.rollNo ? ` · ${t("roll no.")} ${done.rollNo}` : ""}</div>
            </div>
            <a href={`/labels/print?codes=${encodeURIComponent(labels.join(","))}`} target="_blank" rel="noopener noreferrer" className="btn border-white bg-white text-emerald-800">
              <IconPrinter className="h-5 w-5" />{t(done.finished ? "Print new label" : "Print both updated labels")}
            </a>
          </div>
          <p className="text-sm opacity-90">{t("Handle each resulting piece separately, then print its current label.")}</p>
        </div>
        <div className={`grid items-start gap-3 ${done.finished ? "" : "xl:grid-cols-2"}`}>
          <CutDisposition key={done.code} code={done.code} title={t("New piece from cut")} meters={done.cm} newPiece settings={settings} onResolved={setResolution} onBusy={setPieceBusy} />
          {!done.finished && <CutDisposition key={done.parent} code={done.parent} title={t("Remaining roll or piece")} meters={done.leftCm} newPiece={false} settings={settings} onResolved={setResolution} onBusy={setPieceBusy} />}
        </div>
        {done.finished && <div className="card card-pad text-base font-semibold">{t("{code} is used up. Nothing is left on it", { code: done.parent })}</div>}
        <div className="card card-pad flex flex-wrap items-center gap-2">
          {canCutMore && <button type="button" onClick={again} disabled={anyBusy} className="btn btn-lg bg-cut border-cut text-white"><IconScissors /> {t("Cut more from this roll")}</button>}
          {onFinish && <button type="button" disabled={!allHandled || anyBusy} onClick={onFinish} className="btn btn-lg btn-go">{t("Finish cut workflow")}</button>}
          {!onFinish && allHandled && <Link href="/take-out" className="btn btn-lg btn-go">{t("Finish cut workflow")}</Link>}
          {!allHandled && <p className="w-full text-sm text-slate-600">{t("Select a handling action or Handle later for each result before finishing.")}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 flow-workspace">
      <Head />
      {!fixedCode && <ScanBox prompt={t("stepRollOrRack")} sub={owner ? t("A rack shows every roll in it. You can also type the mill's material no.") : t("A rack shows every roll in it")} onScan={search} busy={busy} tone="bg-cut" autoFocus={!roll} manualScope="cut" />}
      {fixedCode && !roll && !busy && <button className="btn btn-sm" onClick={() => search(fixedCode)}>{t("Retry lookup")}</button>}
      <Banner state={banner} />
      {cutOnce && !done && onFinish && <button type="button" disabled={busy} onClick={onFinish} className="btn btn-sm">{t("Finish without another cut")}</button>}

      {list && !fixedCode && (
        <section className="card card-pad flow-history">
          <h2 className="mb-3">{t("1. Choose the roll")}</h2>
          {list.length > 1 && <div className="mb-2 text-base font-semibold text-slate-600">{t("{n} rolls and pieces with meters left. Tap the one on the table.", { n: list.length })}</div>}
          <div className="grid gap-2">
            {list.map((r) => (
              <button key={r.code} onClick={() => { setRoll(r); setKind(null); setMeters(""); setLeftForm(["ROLL", "TAGA", "THAAN"].includes(r.kind) ? r.kind as FormKind : null); }} className={`flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl border-2 p-3 text-left ${roll?.code === r.code ? "border-ink bg-ink text-white" : "border-slate-200 bg-white hover:border-slate-400"}`}>
                <span className="code text-xl sm:text-2xl">{r.code}</span>
                <span className="text-lg font-bold">{t(`k_${r.kind}`)}</span>
                <span className="text-xl sm:text-2xl font-bold tabular-nums">{mtr(r.leftCm)} <span className="text-base font-semibold opacity-70">{t("left")}</span></span>
                <span className="text-lg">{t("rack")}: <b className="font-mono">{r.rack ?? "—"}</b></span>
                <span className="text-lg">{t("Cat {c}", { c: r.category })}{r.count !== null ? ` · ${t("Count {n}", { n: r.count })}` : ""}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {roll && (
        <section className="card card-pad">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-500">{t("Cutting from")}</span>
            <span className="code">{roll.code}</span>
            <span className="pill bg-indigo-50 text-indigo-800">{t(`k_${roll.kind}`)}</span>
            {roll.rollNo && <span className="text-slate-500">{t("roll no.")} {roll.rollNo}</span>}
          </div>
          <h2 className="mb-2 text-base font-bold">2. {t("The new piece is a…")}</h2>
          <div className="grid grid-cols-4 gap-2">
            {kinds.map((k) => (
              <button key={k} onClick={() => setKind(k)} className={`choice ${kind === k ? "choice-on" : ""}`}>
                <span className="text-xl sm:text-2xl">{k === "ROLL" ? "◎" : k === "TAGA" ? "▭" : k === "THAAN" ? "▤" : "✂"}</span>
                {t(`k_${k}`)}
              </button>
            ))}
          </div>
        </section>
      )}

      {roll && kind && (
        <section className="card card-pad space-y-3">
          <h2>3. {t("howMany")}</h2>
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={metersRef}
              value={meters}
              onChange={(e) => setMeters(e.target.value.replace(/[^\d.]/g, ""))}
              inputMode="decimal"
              placeholder="0"
              className={`w-48 rounded-2xl border-2 px-4 py-3 text-right font-mono text-3xl sm:text-4xl font-bold focus:outline-none ${tooMuch ? "border-ret bg-rose-50" : "border-ink"}`}
              onKeyDown={(e) => { if (e.key === "Enter") confirm(); }}
            />
            <span className="text-2xl sm:text-3xl font-bold">m</span>
            <span className="text-lg">{t("of {m} left", { m: mtr(roll.leftCm) })}</span>
            <button type="button" onClick={() => setMeters(m(roll.leftCm))} className="btn">{t("All ({m})", { m: mtr(roll.leftCm) })}</button>
          </div>
          {tooMuch && <div className="rounded-xl bg-rose-100 p-3 text-lg font-bold text-rose-800">✕ {t("Only {m} is left. Enter less.", { m: mtr(roll.leftCm) })}</div>}
          {roll.kind !== "SUITING" && roll.kind !== "CUT" && cm !== null && cm < roll.leftCm && (
            <FormPick value={leftForm} onChange={setLeftForm} label={t("What's left on {code} is now a…", { code: roll.code })} />
          )}

          <p className="text-sm text-slate-600">{t("Record the cut first. Select the destination and print labels afterwards.")}</p>

          <button onClick={confirm} disabled={!canGo} className="btn btn-lg btn-go mt-2 w-full text-xl sm:text-2xl">
            ✂ {t("Cut")} {cm ? mtr(cm) : ""} {kind ? `· ${t(`k_${kind}`)}` : ""}
          </button>
        </section>
      )}
    </div>
  );
}

function Head() {
  const { t } = useT();
  return (
    <FlowHead icon={<IconScissors />} title={t("cut")} sub={t("cutSub")} tone="bg-cut" />
  );
}
