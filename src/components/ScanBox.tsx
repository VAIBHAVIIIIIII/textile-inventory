"use client";
import { useEffect, useRef, useState } from "react";
import { IconCamera, IconScan } from "./icons";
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
}: {
  prompt: string;
  sub?: string;
  onScan: (code: string) => void | Promise<void>;
  busy?: boolean;
  tone?: string;
  autoFocus?: boolean;
}) {
  const { t } = useT();
  const ref = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [camera, setCamera] = useState(false);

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
    <div className={`rounded-3xl p-4 text-white shadow-md sm:p-5 ${tone}`}>
      <div className="flex items-center gap-3">
        <IconScan className="h-9 w-9 shrink-0" />
        <div>
          <div className="text-xl font-extrabold leading-tight sm:text-2xl">{prompt}</div>
          {sub && <div className="text-sm font-semibold opacity-85">{sub}</div>}
        </div>
      </div>
      <form
        className="mt-3 flex gap-2"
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
          className="min-w-0 flex-1 rounded-2xl border-0 bg-white px-4 py-4 font-mono text-2xl font-bold tracking-wider text-ink uppercase placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-white/60"
        />
        <button type="button" onClick={() => setCamera(true)} className="flex shrink-0 flex-col items-center justify-center rounded-2xl bg-white/20 px-3 text-xs font-bold hover:bg-white/30" aria-label={t("camera")}>
          <IconCamera className="h-7 w-7" />
          <span>{t("camera")}</span>
        </button>
      </form>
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
