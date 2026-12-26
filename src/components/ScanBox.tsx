"use client";
import { useEffect, useRef, useState } from "react";
import { IconCamera, IconScan } from "./icons";
import { locationChoicesAction } from "@/app/actions/scan";
import { CameraScanner } from "./CameraScanner";
import { useT } from "./lang";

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
}: {
  prompt: string;
  sub?: string;
  onScan: (code: string) => void | Promise<void>;
  busy?: boolean;
  tone?: string;
  autoFocus?: boolean;
  /** Also offer every location in a list, for when there is no scanner or the label is torn. */
  pickLocation?: boolean;
}) {
  const { t } = useT();
  const ref = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [camera, setCamera] = useState(false);
  const [choices, setChoices] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    if (pickLocation) locationChoicesAction().then(setChoices).catch(() => setChoices([]));
  }, [pickLocation]);

  // Desktops and handheld scanners: keep the box ready. Phones: don't pop the keyboard on their own.
  const desk = () => typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches;

  useEffect(() => {
    if (autoFocus && desk()) ref.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!busy && autoFocus && desk()) ref.current?.focus();
  }, [busy, autoFocus]);

  // A scanner types wherever the focus is. If that's a button or the page, catch the
  // characters here and put them in the box, so a scan is never lost.
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("[data-camera-open]")) return;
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
    if (!c || busy) return;
    setValue("");
    await onScan(c);
    if (desk()) ref.current?.focus();
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  return (
    <div className={`relative overflow-hidden rounded-2xl p-3.5 text-white shadow-lg shadow-slate-900/10 sm:p-5 ${tone}`}>
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-12 h-48 w-48 rounded-full bg-white/10" />
      <div aria-hidden className="pointer-events-none absolute -bottom-20 right-24 h-40 w-40 rounded-full bg-white/5" />
      <div className="relative flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20 sm:h-11 sm:w-11"><IconScan className="h-5 w-5 sm:h-6 sm:w-6" /></span>
        <div>
          <div className="text-base font-bold leading-tight tracking-tight sm:text-xl">{prompt}</div>
          {sub && <div className="text-sm text-white/75">{sub}</div>}
        </div>
      </div>
      <form
        className="relative mt-3 flex gap-1.5 sm:mt-4 sm:gap-2"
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
        <button type="submit" disabled={busy || !value.trim()} className="shrink-0 rounded-xl bg-white px-4 text-base font-bold text-ink shadow-sm hover:bg-slate-100 disabled:opacity-50">{t("OK")}</button>
        <button type="button" onClick={() => setCamera(true)} className="flex min-w-14 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-white/15 px-2 text-[0.6875rem] font-semibold ring-1 ring-white/25 hover:bg-white/25" aria-label={t("camera")}>
          <IconCamera className="h-5 w-5" />
          <span>{t("camera")}</span>
        </button>
      </form>
      {pickLocation && choices.length > 0 && (
        <label className="relative mt-2 flex flex-col gap-1 text-sm text-white/85 sm:flex-row sm:items-center sm:gap-2">
          <span className="shrink-0">{t("No scanner? Choose the location:")}</span>
          <select value="" onChange={(e) => e.target.value && submit(e.target.value)} disabled={busy} className="min-h-10 w-full min-w-0 flex-1 rounded-lg border-0 bg-white/95 px-2 text-[0.9375rem] text-ink">
            <option value="">{t("Choose…")}</option>
            {choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
      )}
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
