import { locale, type Lang } from "./i18n";

/** All days are IST calendar days. */
const IST = 330 * 60000;

export function istDay(d: Date = new Date()): string {
  return new Date(d.getTime() + IST).toISOString().slice(0, 10);
}

/** Start and end (exclusive) of an IST day range as UTC instants. */
export function dayRange(from: string, to: string = from) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86400000);
  return { start, end };
}

export function fmtTime(d: Date, lang: Lang = "en") {
  return d.toLocaleTimeString(locale(lang), { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
}
export function fmtDate(d: Date, lang: Lang = "en") {
  return d.toLocaleDateString(locale(lang), { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
}
export function fmtDateTime(d: Date, lang: Lang = "en") {
  return `${fmtDate(d, lang)}, ${fmtTime(d, lang)}`;
}
export function daysSince(d: Date, now = new Date()) {
  return Math.floor((now.getTime() - d.getTime()) / 86400000);
}
