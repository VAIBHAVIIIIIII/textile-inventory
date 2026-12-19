// Copied from RollCall: date parsing for mill files. Times without a zone are IST.
const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** Dates in reports come as ISO, dd/mm/yyyy (Indian), dd-Mon-yyyy or Mon dd, yyyy. Times without a zone are IST. */
export function parseDate(raw: string | undefined | null): Date | null {
  if (!raw) return null;
  const s = raw.trim().replace(/\s+/g, " ");
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const dt = new Date(s);
    return isNaN(+dt) ? null : dt;
  }
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return ist(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:,? (\d{1,2}):(\d{2})(?::(\d{2}))? ?(am|pm)?)?/i);
  if (m) {
    let h = +(m[4] ?? 0);
    if (m[7]?.toLowerCase() === "pm" && h < 12) h += 12;
    if (m[7]?.toLowerCase() === "am" && h === 12) h = 0;
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return ist(y, +m[2] - 1, +m[1], h, +(m[5] ?? 0), +(m[6] ?? 0));
  }
  m = s.match(/^(\d{1,2})[ -]([A-Za-z]{3})[a-z]*[ ,-]+(\d{4})/);
  if (m && MONTHS[m[2].toLowerCase()] !== undefined) return ist(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  m = s.match(/^([A-Za-z]{3})[a-z]* (\d{1,2}),? (\d{4})/);
  if (m && MONTHS[m[1].toLowerCase()] !== undefined) return ist(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
  const dt = new Date(s);
  return isNaN(+dt) ? null : dt;
}

function ist(y: number, mo: number, day: number, h = 0, mi = 0, se = 0) {
  const dt = new Date(Date.UTC(y, mo, day, h, mi, se) - 330 * 60000);
  return isNaN(+dt) ? null : dt;
}

