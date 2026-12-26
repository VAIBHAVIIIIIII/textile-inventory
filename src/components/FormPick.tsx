"use client";
import { useT } from "./lang";

export type FormKind = "ROLL" | "TAGA" | "THAAN";
const FORMS: FormKind[] = ["ROLL", "TAGA", "THAAN"];

/** Roll, Lump or Book fold: asked at every storing and every cut. */
export function FormPick({ value, onChange, label }: { value: FormKind | null; onChange: (f: FormKind) => void; label?: string }) {
  const { t } = useT();
  return (
    <div>
      {label && <div className="label">{label}</div>}
      <div role="radiogroup" className="grid grid-cols-3 gap-1.5">
        {FORMS.map((f) => (
          <button key={f} type="button" role="radio" aria-checked={value === f} onClick={() => onChange(f)}
            className={`min-h-9 rounded-lg border text-sm font-semibold transition active:scale-[0.97] ${value === f ? "border-ink bg-ink text-white shadow-sm" : "border-slate-200 bg-white hover:border-slate-400"}`}>
            {t(`k_${f}`)}
          </button>
        ))}
      </div>
    </div>
  );
}
