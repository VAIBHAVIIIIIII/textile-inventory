"use client";
import { IconAlert, IconCheck, IconX } from "./icons";
import { useT } from "./lang";

export type BannerState = { kind: "ok" | "error" | "warn"; text: string; sub?: string } | null;

/** The big coloured result after each scan: colour, icon and words together, never colour alone. */
export function Banner({ state, onClose }: { state: BannerState; onClose?: () => void }) {
  const { t } = useT();
  if (!state) return null;
  const s = {
    ok: { box: "bg-emerald-600 text-white", Icon: IconCheck, word: t("DONE") },
    warn: { box: "bg-amber-400 text-amber-950", Icon: IconAlert, word: t("CHECK") },
    error: { box: "bg-rose-600 text-white", Icon: IconX, word: t("PROBLEM") },
  }[state.kind];
  return (
    <div role="status" aria-live="assertive" key={state.text} className={`animate-in flex items-start gap-3 rounded-2xl p-3 shadow-md sm:p-4 ${s.box}`}>
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/25">
        <s.Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold tracking-widest opacity-80">{s.word}</div>
        <div className="text-xl font-bold leading-snug break-words sm:text-2xl">{state.text}</div>
        {state.sub && <div className="mt-1 text-base font-semibold opacity-90">{state.sub}</div>}
      </div>
      {onClose && (
        <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-white/20" aria-label={t("Close")}>
          <IconX className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
