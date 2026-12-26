"use client";
import { useT } from "./lang";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { correctMetersAction, markDamagedAction, clearDamagedAction } from "@/app/actions/admin";

/** Supervisor: mark damaged or clear it. Owner: correct the meters after a re-measure. Every fix is logged. */
export function ItemFixes({ code, status, owner }: { code: string; status: string; owner: boolean }) {
  void owner;
  const { t } = useT();
  const router = useRouter();
  const [note, setNote] = useState("");
  const [meters, setMeters] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const go = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, okText: string) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? { ok: true, text: okText } : { ok: false, text: r.error });
      if (r.ok) { setNote(""); setMeters(""); router.refresh(); }
    });

  return (
    <details className="card card-pad">
      <summary className="cursor-pointer text-lg font-bold">{t("Fix something on {code}", { code })}</summary>
      <div className="mt-3 space-y-3">
        {msg && <div className={`rounded-xl p-3 font-bold ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{msg.text}</div>}
        <label className="block"><span className="label">{t("Note (why)")}</span><input value={note} onChange={(e) => setNote(e.target.value)} className="input" /></label>
        <div className="flex flex-wrap gap-3">
          {status !== "DAMAGED" && status !== "FINISHED" && (
            <button disabled={pending} onClick={() => go(() => markDamagedAction(code, note), t("Marked damaged"))} className="btn btn-danger">{t("Mark damaged")}</button>
          )}
          {status === "DAMAGED" && <button disabled={pending} onClick={() => go(() => clearDamagedAction(code, note), t("Damage cleared"))} className="btn">{t("Clear damaged")}</button>}
        </div>
        {status !== "FINISHED" && (
          <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3">
            <label className="block"><span className="label">{t("Re-measured? Meters left now")}</span><input value={meters} onChange={(e) => setMeters(e.target.value)} inputMode="decimal" className="input w-40" placeholder="e.g. 42.5" /></label>
            <button disabled={pending || !meters} onClick={() => go(() => correctMetersAction(code, meters, note), t("Meters corrected"))} className="btn">{t("Save correction")}</button>
          </div>
        )}
      </div>
    </details>
  );
}
