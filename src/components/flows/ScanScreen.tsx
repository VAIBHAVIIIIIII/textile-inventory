"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ScanResult } from "@/lib/services/tracking";
import { lookupAction } from "@/app/actions/scan";
import { mtr } from "@/lib/meters";
import { MAX_DEPTH } from "@/lib/codes";
import { ScanBox } from "../ScanBox";
import { Banner } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconRackIn, IconRackOut, IconScissors, IconTruck, IconReturn, IconMove, IconTree, IconPrinter, IconRacks } from "../icons";

const STATUS_TONE: Record<string, string> = {
  RECEIVED: "bg-sky-100 text-sky-900", IN_RACK: "bg-emerald-100 text-emerald-900", OUT_OF_RACK: "bg-violet-100 text-violet-900",
  SENT: "bg-slate-800 text-white", AT_VADGAON: "bg-cyan-100 text-cyan-900", RETURNED: "bg-amber-100 text-amber-900", DAMAGED: "bg-rose-100 text-rose-900", FINISHED: "bg-slate-200 text-slate-700",
};

/** One box for any label. A roll or piece shows what can be done with it next; a rack shows what's in it. */
export function ScanScreen({ initial }: { initial: string }) {
  const { t } = useT();
  const [res, setRes] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const first = useRef(initial);

  const scan = useCallback(async (code: string) => {
    setBusy(true);
    const r = await lookupAction(code);
    setBusy(false);
    setRes(r);
    beep(r.type === "error" ? "error" : "ok");
  }, []);

  useEffect(() => {
    if (first.current) scan(first.current);
  }, [scan]);

  const A = ({ href, tone, icon, k }: { href: string; tone: string; icon: React.ReactNode; k: string }) => (
    <Link href={href} className={`flex min-h-20 items-center gap-3 rounded-2xl px-4 py-3 text-xl font-extrabold text-white shadow active:scale-[0.98] ${tone}`}>
      {icon}
      <span>{t(k)}</span>
    </Link>
  );

  return (
    <div className="space-y-4">
      <ScanBox prompt={t("scanAnything")} sub={t("Roll, piece or rack")} onScan={scan} busy={busy} />
      {res?.type === "error" && <Banner state={{ kind: "error", text: res.message }} />}
      {res?.type === "rack" && (
        <div className="card card-pad space-y-4">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="code text-4xl">{res.code}</span>
            <span className="text-lg font-bold text-slate-600">{res.name ? t(res.name) : res.godown === "VADGAON" ? t("Vadgaon godown") : t("Main godown")}</span>
          </div>
          <div className="text-2xl font-extrabold">{t(res.name ? "{n} pieces here" : "{n} pieces in this rack", { n: res.itemCount })}</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <A href={`/put-away?rack=${res.code}`} tone="bg-put" icon={<IconRackIn className="h-9 w-9" />} k="putAway" />
            <A href={`/racks/${res.code}`} tone="bg-ink" icon={<IconRacks className="h-9 w-9" />} k="racks" />
          </div>
        </div>
      )}
      {res?.type === "item" && (
        <div className="card card-pad space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="code text-4xl">{res.code}</span>
            <span className="pill bg-indigo-50 text-lg text-indigo-800">{t(`k_${res.kind}`)}</span>
            <span className={`pill text-lg ${STATUS_TONE[res.status]}`}>{t(`st_${res.status}`)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Fact label={t("metersLeft")} value={mtr(res.leftCm)} big />
            <Fact label={t("rack")} value={res.rack ?? "—"} mono />
            <Fact label={t("category")} value={res.category} />
            <Fact label={t("Sent to")} value={res.destination ? t(`d_${res.destination}`) : "—"} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(res.status === "IN_RACK" || (res.status === "DAMAGED" && res.rack)) && (
              <A href={`/take-out?code=${res.code}`} tone="bg-out" icon={<IconRackOut className="h-9 w-9" />} k="takeOut" />
            )}
            {["RECEIVED", "OUT_OF_RACK", "RETURNED"].includes(res.status) && (
              <A href={`/put-away?code=${res.code}`} tone="bg-put" icon={<IconRackIn className="h-9 w-9" />} k="putAway" />
            )}
            {(res.status === "AT_VADGAON" || (res.status === "SENT" && res.destination === "vadgaon")) && (
              <A href={`/put-away?code=${res.code}`} tone="bg-put" icon={<IconRackIn className="h-9 w-9" />} k="putAway" />
            )}
            {res.status === "IN_RACK" && <A href={`/put-away?mode=move&code=${res.code}`} tone="bg-mov" icon={<IconMove className="h-9 w-9" />} k="move" />}
            {["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "RETURNED"].includes(res.status) && res.leftCm > 0 && res.code.split("-").length <= MAX_DEPTH && (
              <A href={`/cut?code=${res.code}`} tone="bg-cut" icon={<IconScissors className="h-9 w-9" />} k="cut" />
            )}
            {["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "RETURNED"].includes(res.status) && (
              <A href={`/send?code=${res.code}`} tone="bg-send" icon={<IconTruck className="h-9 w-9" />} k="send" />
            )}
            {res.status === "SENT" && <A href={`/return?code=${res.code}`} tone="bg-ret" icon={<IconReturn className="h-9 w-9" />} k="returnPiece" />}
            <A href={`/item/${res.code}`} tone="bg-ink" icon={<IconTree className="h-9 w-9" />} k="history" />
            <A href={`/labels/print?codes=${res.code}`} tone="bg-slate-600" icon={<IconPrinter className="h-9 w-9" />} k="printLabel" />
          </div>
        </div>
      )}
    </div>
  );
}

function Fact({ label, value, big, mono }: { label: string; value: string; big?: boolean; mono?: boolean }) {
  return (
    <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <div className="text-sm font-bold text-slate-500">{label}</div>
      <div className={`${big ? "text-3xl" : "text-2xl"} font-extrabold ${mono ? "font-mono" : ""}`}>{value}</div>
    </div>
  );
}
