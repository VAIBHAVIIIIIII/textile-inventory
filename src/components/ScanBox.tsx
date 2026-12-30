"use client";
import { useEffect, useRef, useState } from "react";
import { IconCamera, IconScan, IconChevron } from "./icons";
import { ItemThumbnail } from "./ItemThumbnail";
import { locationChoicesAction, manualItemsAction, type ManualScope } from "@/app/actions/scan";
import { CameraScanner } from "./CameraScanner";
import { useT } from "./lang";
import { mtr } from "@/lib/meters";
import { ConnectionNotice, useConnection } from "./ConnectionNotice";

/**
 * One big box that takes a scan. A handheld scanner in keyboard mode types the code and
 * presses Enter, so the box keeps focus between scans. The camera button is the backup.
 */
export function ScanBox({
  prompt,
  sub,
  onScan,
  busy,
  tone = "bg-ink",
  autoFocus = true,
  pickLocation = false,
  allowLocation = false,
  manualScope = "any",
}: {
  prompt: string;
  sub?: string;
  onScan: (code: string) => void | boolean | Promise<void | boolean>;
  busy?: boolean;
  tone?: string;
  autoFocus?: boolean;
  /** Also offer every location in a list, for when there is no scanner or the label is torn. */
  pickLocation?: boolean;
  /** Both pieces and locations can be picked, e.g. on the general scan screen. */
  allowLocation?: boolean;
  manualScope?: ManualScope;
}) {
  const { t } = useT();
  const ref = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [camera, setCamera] = useState(false);
  const offline = useConnection();
  const [manual, setManual] = useState(false);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Awaited<ReturnType<typeof manualItemsAction>> | null>(null);
  const [searching, setSearching] = useState(false);
  const [manualError, setManualError] = useState("");
  const [choices, setChoices] = useState<{ value: string; label: string }[]>([]);
  const [choiceError, setChoiceError] = useState(false);
  const [loc, setLoc] = useState("");
  const requestId = useRef(0);
  const submitting = useRef(false);
  useEffect(() => {
    if (!(pickLocation || allowLocation) || !manual || offline) return;
    let cancelled = false;
    locationChoicesAction().then((list) => {
      if (!cancelled) { setChoices(list); setChoiceError(false); }
    }).catch(() => { if (!cancelled) setChoiceError(true); });
    return () => { cancelled = true; };
  }, [pickLocation, allowLocation, offline, manual]);
  useEffect(() => {
    requestId.current++;
    setSearching(false);
    setMatches(null);
    setManualError("");
    setLoc("");
  }, [pickLocation, manualScope]);
  const search = async () => {
    if (!query.trim() || busy || searching || offline) return;
    const id = ++requestId.current;
    setSearching(true);
    setManualError("");
    setMatches(null);
    try {
      const results = await manualItemsAction(query, manualScope);
      if (id === requestId.current) setMatches(results);
    } catch {
      if (id === requestId.current) setManualError(t("Cannot reach the server. Keep this screen open and try again after reconnecting."));
    } finally {
      if (id === requestId.current) setSearching(false);
    }
  };

  // Desktops and handheld scanners: keep the box ready. Phones: don't pop the keyboard on their own.
  const desk = () => typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches;

  useEffect(() => {
    if (autoFocus && !manual && desk()) ref.current?.focus();
  }, [autoFocus, manual]);

  useEffect(() => {
    if (!busy && autoFocus && !manual && desk()) ref.current?.focus();
  }, [busy, autoFocus, manual]);

  // A scanner types wherever the focus is. If that's a button or the page, catch the
  // characters here and put them in the box, so a scan is never lost.
  const valueRef = useRef(value);
  valueRef.current = value;
  const manualRef = useRef(manual);
  manualRef.current = manual;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (manualRef.current || document.querySelector("[data-camera-open]")) return;
      if (e.key.length === 1 && /[0-9A-Za-z-_]/.test(e.key)) {
        e.preventDefault();
        setValue((v) => v + e.key);
        ref.current?.focus({ preventScroll: true });
      } else if (e.key === "Enter" && valueRef.current.trim()) {
        e.preventDefault();
        submitRef.current(valueRef.current);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = async (code: string) => {
    const c = code.trim();
    if (!c || busy || submitting.current) return;
    if (offline) {
      setManualError(t("Offline. Nothing was sent. Keep this screen open and retry after reconnecting."));
      return;
    }
    submitting.current = true;
    try {
      setManualError("");
      const accepted = await onScan(c);
      if (accepted === false) return;
      setValue("");
      setMatches(null);
      setQuery("");
      setLoc("");
      if (!manual && desk()) ref.current?.focus();
    } catch {
      setManualError(t("Connection lost. Save not confirmed. Check the history before retrying."));
    } finally {
      submitting.current = false;
    }
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  return (
    <div className={`scan-station relative overflow-hidden rounded-2xl p-3.5 text-white shadow-lg shadow-slate-900/10 sm:p-5 ${tone}`}>
      <div aria-hidden className="scan-weave pointer-events-none absolute inset-0" />
      <div className="scan-title relative flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20 sm:h-11 sm:w-11"><IconScan className="h-5 w-5 sm:h-6 sm:w-6" /></span>
        <div>
          <div className="text-base font-bold leading-tight tracking-tight sm:text-xl">{prompt}</div>
          {sub && <div className="text-sm text-white/75">{sub}</div>}
        </div>
      </div>
      <ConnectionNotice />
      <form
        className="scan-main-form relative mt-3 flex gap-1.5 sm:mt-4 sm:gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit(value);
        }}
      >
        <input
          ref={ref}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          placeholder={t("scanHint")}
          aria-label={prompt}
          disabled={busy}
          className="min-h-12 min-w-0 flex-1 rounded-xl border-0 bg-white px-3 py-2 font-mono text-lg sm:min-h-14 sm:px-4 sm:text-xl font-semibold tracking-wider text-ink uppercase shadow-sm placeholder:font-sans placeholder:text-[0.9375rem] placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-white/40"
        />
        <button type="submit" disabled={busy || offline || !value.trim()} className="scan-submit shrink-0 rounded-xl bg-white px-4 text-base font-bold text-ink shadow-sm hover:bg-slate-100 disabled:opacity-50">{t("OK")}</button>
        <button type="button" disabled={busy || offline} onClick={() => setCamera(true)} className="scan-camera flex min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-white/15 px-2 text-[0.6875rem] font-semibold ring-1 ring-white/25 hover:bg-white/25" aria-label={t("camera")}>
          <IconCamera className="h-5 w-5" />
          <span>{t("camera")}</span>
        </button>
      </form>
      <button type="button" aria-expanded={manual} onClick={() => { setManual((v) => !v); setManualError(""); }} className="manual-toggle relative mt-2 flex min-h-10 w-full items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-left text-sm font-bold ring-1 ring-white/25 hover:bg-white/20">
        {t("Manual entry (no scanner / torn label)")} <span aria-hidden>{manual ? "−" : "+"}</span>
      </button>
      {manual && (
        <div className="manual-surface relative mt-2 space-y-2 rounded-xl bg-white p-3 text-ink">
          {!pickLocation && (
            <>
              <div className="text-sm font-semibold">{t("Find the correct roll or piece by its number, category or current location. Choose the matching record.")}</div>
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); search(); }}>
                <input className="input input-sm min-w-0 flex-1" value={query} onChange={(e) => {
                  ++requestId.current;
                  setQuery(e.target.value); setMatches(null); setManualError(""); setSearching(false);
                }} aria-label={t("Find roll or piece")} placeholder={t("Roll no., code, category, location or *")} />
                <button type="submit" disabled={busy || searching || offline || !query.trim()} className="btn btn-primary btn-sm">{t("search")}</button>
              </form>
              <p className="text-xs text-slate-500">{t("Type * to browse. The owner can also search mill or material numbers.")}</p>
              {matches && (matches.rows.length ? (
                <div className="space-y-1">
                  <div className="max-h-72 space-y-1 overflow-y-auto rounded-lg">
                    {matches.rows.map((r) => (
                      <button key={r.code} type="button" disabled={busy || offline} onClick={() => submit(r.code)} className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-slate-200 bg-slate-50 p-2 text-left text-sm hover:border-slate-500">
                        <ItemThumbnail kind={r.kind} />
                        <span className="min-w-0 flex-1">
                          <b className="block">{t(`k_${r.kind}`)}{r.rollNo ? ` · ${t("Roll no.")} ${r.rollNo}` : ""} · {mtr(r.leftCm)}</b>
                          <span className="block text-slate-500"><span className="code">{r.code}</span> · {t("category")} {r.category} · {r.rack || t(`st_${r.status}`)}</span>
                        </span>
                        <IconChevron className="h-4 w-4 shrink-0 text-slate-400" />
                      </button>
                    ))}
                  </div>
                  {matches.limited && <p className="text-xs text-slate-500">{t("First 60 matches. Narrow the search if the correct piece is not shown.")}</p>}
                </div>
              ) : <p role="status" className="text-sm font-semibold text-rose-700">{t("No matching pieces. Check the number or try another search.")}</p>)}
            </>
          )}
          {(pickLocation || allowLocation) && (
            <div className="space-y-1">
              <label className="block text-sm font-semibold">{t("No scanner? Choose the location:")}
                <select value={loc} onChange={(e) => setLoc(e.target.value)} className="input input-sm mt-1" disabled={busy || offline || !choices.length}>
                  <option value="">{t("Choose…")}</option>
                  {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </label>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy || offline || !loc} onClick={() => submit(loc)}>{t("confirm")}</button>
              {choiceError && <p role="status" className="text-sm text-rose-700">{t("Could not load locations. Type the location code in the box above or reopen manual entry to retry.")}</p>}
            </div>
          )}
        </div>
      )}
      {manualError && <p role="alert" className="relative mt-2 rounded-lg bg-white/95 p-2 text-sm font-semibold text-rose-800">{manualError}</p>}
      {camera && (
        <CameraScanner
          onClose={() => setCamera(false)}
          onCode={(c) => {
            setCamera(false);
            submit(c);
          }}
        />
      )}
    </div>
  );
}
