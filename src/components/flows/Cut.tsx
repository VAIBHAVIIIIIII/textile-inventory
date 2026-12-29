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
import { IconPrinter, IconRackIn, IconScissors, IconTruck } from "../icons";
import { FormPick, type FormKind } from "../FormPick";
import { useFloorRequest } from "../ConnectionNotice";

type Roll = Awaited<ReturnType<typeof findRollsToCut>>[number];
type Kind = "ROLL" | "TAGA" | "THAAN" | "CUT";
type Done = { code: string; rollNo: string | null; kind: Kind; parent: string; leftCm: number; finished: boolean; parentInRack: string | null; cm: number };

/**
 * Cutting: find the roll (scan it, or scan its rack to list every roll in that rack; the owner can
 * also type the mill's material no.),
 * choose what you're making and how many meters. The new piece gets its own code and label.
 */
export function Cut({ initialCode, destinations, owner, fixedCode }: { initialCode: string; destinations: { key: string; label: string }[]; owner: boolean; fixedCode?: string }) {
  const { t } = useT();
  const [list, setList] = useState<Roll[] | null>(null);
  const [roll, setRoll] = useState<Roll | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [meters, setMeters] = useState("");
  const [dest, setDest] = useState<string>("");
  const [leftForm, setLeftForm] = useState<FormKind | null>(null);
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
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
    if (!canGo) return;
    const r = await request(() => cutAction({ parentCode: roll!.code, kind: kind!, cm: cm!, destination: dest || null, requireOut: !!fixedCode, leftForm: roll!.kind === "SUITING" || roll!.kind === "CUT" ? null : leftForm }), true);
    if (!r) return false;
    if (!r.ok) {
      setBanner({ kind: "error", text: r.error });
      beep("error");
      return;
    }
    beep("ok");
    setBanner(null);
    setDone({ code: r.code, rollNo: r.rollNo ?? null, kind: kind!, parent: r.parent, leftCm: r.leftCm, finished: r.finished, parentInRack: r.parentInRack, cm: cm! });
  };

  const again = () => {
    const parent = done?.parent;
    setDone(null);
    setKind(null);
    setMeters("");
    setDest("");
    if (parent) search(parent);
  };

  if (done) {
    return (
      <div className="space-y-4">
        <Head />
        <div className="animate-in space-y-3 rounded-2xl bg-emerald-600 p-4 text-white shadow-lg">
          <div className="text-xs font-bold tracking-widest opacity-90">{t("✓ NEW PIECE MADE")}</div>
          <div className="code text-3xl sm:text-4xl">{done.code}</div>
          <div className="text-base font-semibold">{t(`k_${done.kind}`)} · {t("{m} cut from {code}", { m: mtr(done.cm), code: done.parent })}{done.rollNo ? ` · ${t("roll no.")} ${done.rollNo}` : ""}</div>
          <div className="grid grid-cols-3 gap-2">
            <Link href={`/labels/print?codes=${done.code}&auto=1`} className="btn border-white bg-white text-emerald-800"><IconPrinter className="h-4 w-4" /> {t("New label")}</Link>
            <Link href={`/put-away?code=${done.code}`} className="btn border-white/40 bg-white/15 text-white hover:bg-white/25"><IconRackIn className="h-4 w-4" /> {t("Location")}</Link>
            <Link href={`/scan?code=${done.code}`} className="btn border-white/40 bg-white/15 text-white hover:bg-white/25"><IconTruck className="h-4 w-4" /> {t("Send")}</Link>
          </div>
        </div>
        <div className="card card-pad space-y-3">
          {done.finished ? (
            <div className="text-xl font-bold">{t("{code} is used up. Nothing is left on it", { code: done.parent })}</div>
          ) : (
            <>
              <div className="text-xl font-bold">{t("{m} left on {code}", { m: mtr(done.leftCm), code: done.parent })}</div>
              {done.parentInRack ? (
                <div className="text-lg">{t("It is still listed in rack {rack}", { rack: done.parentInRack })}</div>
              ) : (
                <>
                  <div className="text-lg font-bold">{t("restOfRoll")}</div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Link href={`/put-away?code=${done.parent}`} className="btn btn-lg bg-put border-put text-white"><IconRackIn /> {t("backToRack")}</Link>
                    <Link href="/" className="btn btn-lg">{t("keepAtTable")}</Link>
                  </div>
                </>
              )}
            </>
          )}
          <div className="flex flex-wrap gap-3 pt-2">
            {!done.finished && <button onClick={again} className="btn btn-lg bg-cut border-cut text-white"><IconScissors /> {t("Cut more from this roll")}</button>}
            <Link href={`/item/${done.code}`} className="btn btn-lg">{t("history")}</Link>
          </div>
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

          <h2 className="pt-2">4. {t("whereGoing")}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button onClick={() => setDest("")} className={`choice min-h-14 text-base ${dest === "" ? "choice-on" : ""}`}>{t("notKnown")}</button>
            {destinations.map((d) => (
              <button key={d.key} onClick={() => setDest(d.key)} className={`choice min-h-14 text-base ${dest === d.key ? "choice-on" : ""}`}>{t(d.label)}</button>
            ))}
          </div>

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
