"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cutAction, findRollsToCut } from "@/app/actions/scan";
import { m, mtr, toCm } from "@/lib/meters";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconPrinter, IconRackIn, IconScissors } from "../icons";

type Roll = Awaited<ReturnType<typeof findRollsToCut>>[number];
type Kind = "TAGA" | "THAAN" | "CUT";
type Done = { code: string; parent: string; leftCm: number; finished: boolean; parentInRack: string | null; cm: number };

/**
 * Cutting: find the roll (scan it, or scan its rack to list every roll in that rack; the owner can
 * also type the mill's material no.),
 * choose what you're making and how many meters. The new piece gets its own code and label.
 */
export function Cut({ initialCode, destinations, owner }: { initialCode: string; destinations: { key: string; label: string }[]; owner: boolean }) {
  const { t } = useT();
  const [list, setList] = useState<Roll[] | null>(null);
  const [roll, setRoll] = useState<Roll | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const [meters, setMeters] = useState("");
  const [dest, setDest] = useState<string>("");
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const started = useRef(false);
  const metersRef = useRef<HTMLInputElement>(null);

  const search = useCallback(async (q: string) => {
    setBusy(true);
    const rows = await findRollsToCut(q);
    setBusy(false);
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
    setRoll(exact ?? (rows.length === 1 ? rows[0] : null));
    setKind(null);
    setMeters("");
  }, []);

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
  const kinds: Kind[] = roll && roll.code.includes("-") ? ["THAAN", "CUT"] : ["TAGA", "THAAN", "CUT"];

  const confirm = async () => {
    if (!canGo) return;
    setBusy(true);
    const r = await cutAction({ parentCode: roll!.code, kind: kind!, cm: cm!, destination: dest || null });
    setBusy(false);
    if (!r.ok) {
      setBanner({ kind: "error", text: r.error });
      beep("error");
      return;
    }
    beep("ok");
    setBanner(null);
    setDone({ code: r.code, parent: r.parent, leftCm: r.leftCm, finished: r.finished, parentInRack: r.parentInRack, cm: cm! });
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
        <div className="space-y-4 rounded-3xl bg-emerald-600 p-5 text-white shadow-lg">
          <div className="text-lg font-extrabold tracking-widest opacity-90">{t("✓ NEW PIECE MADE")}</div>
          <div className="code text-5xl sm:text-6xl">{done.code}</div>
          <div className="text-2xl font-bold">{t("{m} cut from {code}", { m: mtr(done.cm), code: done.parent })}</div>
          <Link href={`/labels/print?codes=${done.code}&auto=1`} className="btn btn-lg w-full border-white bg-white text-emerald-800 sm:w-auto">
            <IconPrinter /> {t("printLabel")}
          </Link>
        </div>
        <div className="card card-pad space-y-3">
          {done.finished ? (
            <div className="text-xl font-extrabold">{t("{code} is used up. Nothing is left on it", { code: done.parent })}</div>
          ) : (
            <>
              <div className="text-xl font-extrabold">{t("{m} left on {code}", { m: mtr(done.leftCm), code: done.parent })}</div>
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
    <div className="space-y-4">
      <Head />
      <ScanBox prompt={t("stepRollOrRack")} sub={owner ? t("A rack shows every roll in it. You can also type the mill's material no.") : t("A rack shows every roll in it")} onScan={search} busy={busy} tone="bg-cut" autoFocus={!roll} />
      <Banner state={banner} />

      {list && (
        <section className="card card-pad">
          <h2 className="mb-3">{t("1. Choose the roll")}</h2>
          {list.length > 1 && <div className="mb-2 text-base font-semibold text-slate-600">{t("{n} rolls and pieces with meters left. Tap the one on the table.", { n: list.length })}</div>}
          <div className="grid gap-2">
            {list.map((r) => (
              <button key={r.code} onClick={() => { setRoll(r); setKind(null); setMeters(""); }} className={`flex flex-wrap items-center gap-x-5 gap-y-1 rounded-2xl border-[3px] p-3 text-left ${roll?.code === r.code ? "border-ink bg-ink text-white" : "border-slate-200 bg-white hover:border-slate-400"}`}>
                <span className="code text-2xl">{r.code}</span>
                <span className="text-lg font-bold">{t(`k_${r.kind}`)}</span>
                <span className="text-2xl font-extrabold tabular-nums">{mtr(r.leftCm)} <span className="text-base font-semibold opacity-70">{t("left")}</span></span>
                <span className="text-lg">{t("rack")}: <b className="font-mono">{r.rack ?? "—"}</b></span>
                <span className="text-lg">{t("Cat {c}", { c: r.category })}{r.count !== null ? ` · ${t("Count {n}", { n: r.count })}` : ""}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {roll && (
        <section className="card card-pad">
          <h2 className="mb-3">2. {t("whatKind")}</h2>
          <div className="grid grid-cols-3 gap-3">
            {kinds.map((k) => (
              <button key={k} onClick={() => setKind(k)} className={`choice ${kind === k ? "choice-on" : ""}`}>
                <span className="text-2xl">{k === "TAGA" ? "▭" : k === "THAAN" ? "▤" : "✂"}</span>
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
              className={`w-48 rounded-2xl border-[3px] px-4 py-3 text-right font-mono text-4xl font-extrabold focus:outline-none ${tooMuch ? "border-ret bg-rose-50" : "border-ink"}`}
              onKeyDown={(e) => { if (e.key === "Enter") confirm(); }}
            />
            <span className="text-3xl font-extrabold">m</span>
            <span className="text-lg">{t("of {m} left", { m: mtr(roll.leftCm) })}</span>
            <button type="button" onClick={() => setMeters(m(roll.leftCm))} className="btn">{t("All ({m})", { m: mtr(roll.leftCm) })}</button>
          </div>
          {tooMuch && <div className="rounded-xl bg-rose-100 p-3 text-lg font-bold text-rose-800">✕ {t("Only {m} is left. Enter less.", { m: mtr(roll.leftCm) })}</div>}

          <h2 className="pt-2">4. {t("whereGoing")}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button onClick={() => setDest("")} className={`choice min-h-14 text-base ${dest === "" ? "choice-on" : ""}`}>{t("notKnown")}</button>
            {destinations.map((d) => (
              <button key={d.key} onClick={() => setDest(d.key)} className={`choice min-h-14 text-base ${dest === d.key ? "choice-on" : ""}`}>{t(d.label)}</button>
            ))}
          </div>

          <button onClick={confirm} disabled={!canGo} className="btn btn-lg btn-go mt-2 w-full text-2xl">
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
    <div className="flex items-center gap-3 rounded-3xl bg-cut px-4 py-3 text-white">
      <IconScissors className="h-10 w-10" />
      <div>
        <h1>{t("cut")}</h1>
        <div className="text-base font-semibold opacity-90">{t("cutSub")}</div>
      </div>
    </div>
  );
}
