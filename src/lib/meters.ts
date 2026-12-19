/** Meters are kept as whole centimetres so sums never drift: 99.6 m is 9960. */

export function toCm(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const s = String(input).trim().replace(/,/g, ".").replace(/\s*m(eters?|trs?)?$/i, "");
  if (!s || !/^\d*\.?\d+$/.test(s)) return null;
  const cm = Math.round(parseFloat(s) * 100);
  return Number.isFinite(cm) ? cm : null;
}

/** 9960 -> "99.6", 10000 -> "100", 1255 -> "12.55" */
export function m(cm: number | null | undefined): string {
  if (cm === null || cm === undefined) return "";
  const neg = cm < 0;
  const a = Math.abs(cm);
  const whole = Math.floor(a / 100);
  const frac = a % 100;
  const out = frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}`;
  return (neg ? "-" : "") + out;
}

/** "99.6 m" */
export const mtr = (cm: number | null | undefined) => (cm === null || cm === undefined ? "" : `${m(cm)} m`);
