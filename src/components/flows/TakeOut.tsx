"use client";
import { FlowHead } from "../FlowHead";
import { locale } from "@/lib/i18n";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseScan } from "@/lib/codes";
import { lookupAction, takeOutAction } from "@/app/actions/scan";
import { mtr } from "@/lib/meters";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconAlert, IconRackOut } from "../icons";
import { Step } from "./PutAway";

type Picked = { code: string; rack: string | null; leftCm: number };
type Mismatch = { code: string; listed: string | null; scanned: string };
type Row = { code: string; rack: string; warning: boolean; at: string };

/** Take-out: scan the roll, then the rack it came from. A wrong rack is caught and logged. */
export function TakeOut({ initialCode }: { initialCode: string }) {
  const { lang, t } = useT();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [mismatch, setMismatch] = useState<Mismatch | null>(null);
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const started = useRef(false);

  const err = (text: string, sub?: string) => {
    setBanner({ kind: "error", text, sub });
    beep("error");
  };

  const pick = useCallback(async (raw: string) => {
    setBusy(true);
    const r = await lookupAction(raw);
    setBusy(false);
    if (r.type === "error") return err(r.message);
    if (r.type === "rack") return err(t("That is rack {rack}", { rack: r.code }), t("stepRoll"));
    if (r.status !== "IN_RACK" && !(r.status === "DAMAGED" && r.rack)) return err(t("{code} is not in a rack right now ({status})", { code: r.code, status: `@st_${r.status}` }));
    setNext(null);
    setPicked({ code: r.code, rack: r.rack, leftCm: r.leftCm });
    setBanner({ kind: "ok", text: t("{code}: listed in {rack}", { code: r.code, rack: r.rack }), sub: t("stepRackOut") });
    beep("ok");
  }, [t]);

  const finish = (code: string, rack: string, warning: boolean, message: string) => {
    setRows((x) => [{ code, rack, warning, at: new Date().toLocaleTimeString(locale(lang), { hour: "numeric", minute: "2-digit" }) }, ...x]);
    setBanner({ kind: warning ? "warn" : "ok", text: message, sub: t("Scan the next roll") });
    beep(warning ? "warn" : "ok");
    setPicked(null);
    setMismatch(null);
    setNext(code);
  };

  const onScan = useCallback(async (raw: string) => {
    if (mismatch) return;
    const p = parseScan(raw);
    if (!picked) {
      if (p.type === "rack") return err(t("Scan the roll first"), t("Roll first, then the rack"));
      return pick(raw);
    }
    if (p.type !== "rack") {
      if (p.type === "item") return pick(raw); // changed their mind: a different roll
      return err(p.type === "typo" ? t(p.message) : t("{code} is not a rack code. Rack codes start with K-", { code: raw }), t("stepRackOut"));
    }
    setBusy(true);
    const r = await takeOutAction(picked.code, p.code);
    setBusy(false);
    if (!r.ok) return err(r.error);
    const res = r.result;
    if (res.ok) return finish(res.code, res.rack, false, res.message);
    setMismatch({ code: res.code, listed: res.listed, scanned: res.scanned });
    setBanner(null);
    beep("error");
  }, [picked, mismatch, pick, t]);

  const resolve = async (how: "found_here" | "look_again") => {
    if (!mismatch) return;
    setBusy(true);
    const r = await takeOutAction(mismatch.code, mismatch.scanned, how);
    setBusy(false);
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

  return (
    <div className="space-y-4">
      <FlowHead icon={<IconRackOut />} title={t("takeOut")} sub={t("takeOutSub")} tone="bg-out" />
      <div className="grid grid-cols-2 gap-3">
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
        />
      )}
      <Banner state={banner} />

      {next && !picked && (
        <div className="card card-pad animate-in">
          <div className="mb-2 text-sm font-semibold">{t("What next for {code}?", { code: next })}</div>
          <div className="grid grid-cols-3 gap-2">
            <Link href={`/cut?code=${next}`} className="btn btn-lg border-cut bg-cut text-white hover:brightness-95">{t("cut")}</Link>
            <Link href={`/put-away?mode=move&code=${next}`} className="btn btn-lg border-mov bg-mov text-white hover:brightness-95">{t("Shift")}</Link>
            <Link href={`/scan?code=${next}`} className="btn btn-lg">{t("More")}</Link>
          </div>
          <p className="mt-2 text-xs text-slate-500">{t("Shift puts it in another location. More shows send and every other action.")}</p>
        </div>
      )}
      {rows.length > 0 && (
        <div className="card overflow-x-auto">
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
      <div className="flex gap-3">
        <button className="btn" onClick={() => { setPicked(null); setMismatch(null); setBanner(null); }}>{t("startAgain")}</button>
        <Link href="/" className="btn">{t("done")}</Link>
      </div>
    </div>
  );
}
