"use client";
import { locale } from "@/lib/i18n";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseScan } from "@/lib/codes";
import { putAwayAction } from "@/app/actions/scan";
import { ScanBox } from "../ScanBox";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconMove, IconRackIn } from "../icons";

type Row = { code: string; rack: string; moved: string | null; at: string };

/**
 * Put-away: scan the rack, then one or more rolls. Each roll goes into that rack until a
 * different rack is scanned. A roll that is already in another rack is moved (and logged).
 */
export function PutAway({ initialRack, initialCode, move }: { initialRack: string; initialCode: string; move: boolean }) {
  const { lang, t } = useT();
  const [rack, setRack] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  const place = useCallback(async (rackCode: string, item: string) => {
    setBusy(true);
    const r = await putAwayAction(rackCode, item);
    setBusy(false);
    if (!r.ok) {
      setBanner({ kind: "error", text: r.error });
      beep("error");
      return;
    }
    setBanner({ kind: "ok", text: r.message });
    beep("ok");
    if (r.already) return;
    setRows((x) => [{ code: r.code, rack: r.rack, moved: r.moved, at: new Date().toLocaleTimeString(locale(lang), { hour: "numeric", minute: "2-digit" }) }, ...x]);
  }, []);

  const onScan = useCallback(
    async (raw: string) => {
      const p = parseScan(raw);
      if (p.type === "rack") {
        setRack(p.code);
        if (pending) {
          setPending(null);
          await place(p.code, pending);
        } else {
          setBanner({ kind: "ok", text: t("Rack {rack} ready", { rack: p.code }), sub: t("stepRolls") });
          beep("ok");
        }
        return;
      }
      if (p.type === "typo") {
        setBanner({ kind: "error", text: t(p.message) });
        beep("error");
        return;
      }
      if (p.type !== "item") {
        setBanner({ kind: "error", text: t("{code} is not one of our codes", { code: raw }) });
        beep("error");
        return;
      }
      if (!rack) {
        setPending(p.code);
        setBanner({ kind: "warn", text: t("Scan the rack first"), sub: t("{code} is waiting. Scan the rack label where it goes", { code: p.code }) });
        beep("warn");
        return;
      }
      await place(rack, p.code);
    },
    [rack, pending, place, t],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      if (initialRack) await onScan(initialRack);
      if (initialCode) {
        if (initialRack) await place(parseScan(initialRack).code, initialCode);
        else {
          setPending(parseScan(initialCode).code);
          setBanner({ kind: "warn", text: move ? t("Scan the new rack for {code}", { code: parseScan(initialCode).code }) : t("Scan the rack for {code}", { code: parseScan(initialCode).code }) });
        }
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const here = rows.filter((r) => r.rack === rack);
  const tone = move ? "bg-mov" : "bg-put";

  return (
    <div className="space-y-4">
      <div className={`flex items-center gap-3 rounded-3xl px-4 py-3 text-white ${tone}`}>
        {move ? <IconMove className="h-10 w-10" /> : <IconRackIn className="h-10 w-10" />}
        <div>
          <h1>{t(move ? "move" : "putAway")}</h1>
          <div className="text-base font-semibold opacity-90">{t(move ? "moveSub" : "putAwaySub")}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Step n={1} done={!!rack} active={!rack} title={t("stepRack")} value={rack} />
        <Step n={2} done={here.length > 0} active={!!rack} title={move ? t("stepPiece") : t("stepRolls")} value={rack ? t("{n} placed", { n: here.length }) : pending ?? null} />
      </div>

      <ScanBox prompt={rack ? t("stepRolls") : t("stepRack")} sub={rack ? t("Rack {rack} · scan another rack to switch", { rack }) : pending ? t("{code} is waiting", { code: pending }) : undefined} onScan={onScan} busy={busy} tone={tone} />
      <Banner state={banner} />

      {rack && here.length > 0 && (
        <div className="rounded-2xl bg-emerald-50 p-4 text-2xl font-extrabold text-emerald-900 ring-2 ring-emerald-300">
          ✓ {t(here.length === 1 ? "{n} piece placed in {rack}" : "{n} pieces placed in {rack}", { n: here.length, rack })}
        </div>
      )}

      {rows.length > 0 && (
        <div className="card overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>#</th><th>{t("code")}</th><th>{t("rack")}</th><th>{t("What happened")}</th><th>{t("Time")}</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.code}-${i}`}>
                  <td className="num text-slate-500">{rows.length - i}</td>
                  <td><Link href={`/item/${r.code}`} className="code text-put">{r.code}</Link></td>
                  <td className="code">{r.rack}</td>
                  <td>{r.moved ? <span className="pill bg-cyan-100 text-cyan-900">{t("Moved from {rack}", { rack: r.moved })}</span> : <span className="pill bg-emerald-100 text-emerald-900">{t("Placed")}</span>}</td>
                  <td className="text-slate-500">{r.at}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex gap-3">
        <button className="btn" onClick={() => { setRack(null); setPending(null); setBanner(null); }}>{t("startAgain")}</button>
        <Link href="/" className="btn">{t("done")}</Link>
      </div>
    </div>
  );
}

export function Step({ n, title, value, done, active }: { n: number; title: string; value: string | null; done: boolean; active: boolean }) {
  return (
    <div className={`rounded-2xl p-3 ring-2 ${done ? "bg-emerald-50 ring-emerald-400" : active ? "bg-white ring-ink" : "bg-slate-100 ring-slate-200 opacity-70"}`}>
      <div className="flex items-center gap-2">
        <span className={`flex h-8 w-8 items-center justify-center rounded-full text-lg font-extrabold ${done ? "bg-emerald-600 text-white" : "bg-ink text-white"}`}>{done ? "✓" : n}</span>
        <span className="text-base font-bold leading-tight">{title}</span>
      </div>
      <div className="mt-1 min-h-8 font-mono text-2xl font-extrabold">{value ?? "—"}</div>
    </div>
  );
}
