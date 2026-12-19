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

export function fmtTime(d: Date) {
  return d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true });
}
export function fmtDate(d: Date) {
  return d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
}
export function fmtDateTime(d: Date) {
  return `${fmtDate(d)}, ${fmtTime(d)}`;
}
export function daysSince(d: Date, now = new Date()) {
  return Math.floor((now.getTime() - d.getTime()) / 86400000);
}
