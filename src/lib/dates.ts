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
