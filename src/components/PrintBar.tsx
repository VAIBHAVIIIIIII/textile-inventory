"use client";
import { useT } from "./lang";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { logLabelsAction, printToNetworkAction } from "@/app/actions/scan";
import { IconDownload, IconPrinter } from "./icons";

/** Logs the labels (a second label for a code counts as a reprint), then opens the print window. */
export function PrintBar({ codes, auto, wifi }: { codes: string[]; auto: boolean; wifi?: boolean }) {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [printed, setPrinted] = useState(false);
  const once = useRef(false);
  const [note, setNote] = useState<string | null>(null);
  const toWifi = async () => {
    setBusy(true);
    const r = await printToNetworkAction(codes);
    setBusy(false);
    setNote(r.ok ? t(r.n === 1 ? "{n} label sent to the printer" : "{n} labels sent to the printer", { n: r.n }) : r.error);
  };

  const go = async () => {
    if (!codes.length) return;
    setBusy(true);
    await logLabelsAction(codes);
    setBusy(false);
    setPrinted(true);
    window.print();
  };

  useEffect(() => {
    if (auto && !once.current) {
      once.current = true;
      go();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  return (
    <div className="no-print mb-5 flex flex-wrap items-center gap-3 rounded-2xl bg-slate-700 p-4 text-white">
      <IconPrinter className="h-9 w-9" />
      <div className="mr-auto">
        <div className="text-2xl font-bold">{t(codes.length === 1 ? "{n} label" : "{n} labels", { n: codes.length })}</div>
        <div className="text-sm opacity-80">{t("Roll and rack labels 75 × 50 mm, piece labels 50 × 25 mm. Choose the label printer in the print window.")}</div>
      </div>
      <button onClick={go} disabled={busy || !codes.length} className="btn btn-lg border-white bg-white text-slate-800"><IconPrinter /> {printed ? t("Print again") : t("Print")}</button>
      {wifi && <button onClick={toWifi} disabled={busy || !codes.length} className="btn btn-lg border-white bg-emerald-500 text-white">{t("Wi-Fi printer")}</button>}
      {note && <div className="w-full text-sm font-semibold">{note}</div>}
      <a href={`/api/labels/zpl?codes=${codes.join(",")}`} className="btn border-white/50 bg-transparent text-white"><IconDownload className="h-5 w-5" /> {t("ZPL file")}</a>
      <button onClick={() => router.back()} className="btn border-white/50 bg-transparent text-white">{t("Back")}</button>
    </div>
  );
}
