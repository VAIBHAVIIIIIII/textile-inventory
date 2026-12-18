/** Start of the current day / month in IST, as a UTC Date. */
export function istStartOfDay(daysBack = 0) {
  const now = new Date(Date.now() + 330 * 60000);
  const d = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysBack);
  return new Date(d - 330 * 60000);
}
export function istStartOfMonth() {
  const now = new Date(Date.now() + 330 * 60000);
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 330 * 60000);
}
export function parseRange(from?: string, to?: string, defaultDays = 30) {
  const start = from ? new Date(`${from}T00:00:00+05:30`) : istStartOfDay(defaultDays - 1);
  const end = to ? new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 864e5) : new Date(istStartOfDay(0).getTime() + 864e5);
  return { start, end };
}

/** A named period in IST: this month, last month, this financial year (from 1 April), or from/to dates. */
export function periodRange(period?: string, from?: string, to?: string) {
  const now = new Date(Date.now() + 330 * 60000);
  const y = now.getUTCFullYear(), m = now.getUTCMonth();
  const ist = (yy: number, mm: number, dd = 1) => new Date(Date.UTC(yy, mm, dd) - 330 * 60000);
  if (period === "custom" && (from || to)) return { key: "custom", ...parseRange(from, to, 30) };
  if (period === "last") return { key: "last", start: ist(y, m - 1), end: ist(y, m) };
  if (period === "fy") {
    const fy = m >= 3 ? y : y - 1;
    return { key: "fy", start: ist(fy, 3), end: ist(fy + 1, 3) };
  }
  return { key: "month", start: ist(y, m), end: ist(y, m + 1) };
}
