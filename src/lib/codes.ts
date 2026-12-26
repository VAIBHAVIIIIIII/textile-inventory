/**
 * Our own codes. A roll code is R + 5 random characters + 1 check character (R7KQ2M4);
 * suiting book folds use S. The random part holds nothing from the mill's numbers, so it
 * can't be worked backwards. Characters are 0-9 and A-Z without I, L, O and U, so 1/I and
 * 0/O can't be confused when a code is typed. The check character (Luhn mod 32) catches a
 * single wrong character and most swapped neighbours.
 *
 * Child pieces take the parent's code plus a two-digit number: R7KQ2M4-01, R7KQ2M4-01-02, R7KQ2M4-01-02-03.
 * Spots that aren't racks (open area, under the table) get rack-style codes like K-OPEN-1.
 * Rack codes start with K-: K-A01-3 is rack A01, shelf 3.
 */

export const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const N = ALPHABET.length; // 32
export const RANDOM_LENGTH = 5;
export const MAX_CHILDREN = 99;
export const MAX_DEPTH = 3; // roll -> thaan -> cut piece, plus one more cut of a piece that came back (four levels)

export type ItemPrefix = "R" | "S";

function checkChar(body: string): string {
  let factor = 2;
  let sum = 0;
  for (let i = body.length - 1; i >= 0; i--) {
    const cp = ALPHABET.indexOf(body[i]);
    if (cp < 0) throw new Error(`Bad character ${body[i]}`);
    let addend = factor * cp;
    factor = factor === 2 ? 1 : 2;
    addend = Math.floor(addend / N) + (addend % N);
    sum += addend;
  }
  return ALPHABET[(N - (sum % N)) % N];
}

/** A fresh random top-level code, e.g. R7KQ2M4. The caller rejects one that already exists. */
export function newTopCode(prefix: ItemPrefix): string {
  // 256 is a multiple of 32, so byte % 32 is unbiased. Web Crypto works on the server and in browsers.
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(RANDOM_LENGTH));
  let body = prefix;
  for (const b of bytes) body += ALPHABET[b % N];
  return body + checkChar(body);
}

export function isValidTopCode(code: string): boolean {
  if (!/^[RS][0-9A-HJKMNP-TV-Z]{6}$/.test(code)) return false;
  return checkChar(code.slice(0, -1)) === code.slice(-1);
}

export function childCode(parentCode: string, n: number): string {
  if (n < 1 || n > MAX_CHILDREN) throw new Error(`A piece can have at most ${MAX_CHILDREN} children`);
  return `${parentCode}-${String(n).padStart(2, "0")}`;
}

export function rackCode(row: string, shelf: number): string {
  if (!shelf) return `K-${row.toUpperCase()}`;
  return `K-${row.toUpperCase()}-${shelf}`;
}

export type ParsedScan =
  | { type: "rack"; code: string }
  | { type: "item"; code: string; top: string; depth: number }
  | { type: "typo"; code: string; message: string }
  | { type: "unknown"; code: string };

/**
 * Read whatever a scanner or a person typed. Scanners in keyboard mode may add spaces or
 * lower case; people may type O for 0 or I/L for 1, so those are mended before checking.
 */
export function parseScan(raw: string): ParsedScan {
  let s = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (!s) return { type: "unknown", code: "" };
  if (/^K[-_]?[A-Z0-9]+[-_][0-9]+$/.test(s)) {
    const m = s.match(/^K[-_]?([A-Z0-9]+)[-_]([0-9]+)$/)!;
    return { type: "rack", code: `K-${m[1]}-${parseInt(m[2], 10)}` };
  }
  // A rack with no shelves, numbered like K-01 to K-39.
  if (/^K[-_][0-9]{1,3}$/.test(s)) return { type: "rack", code: `K-${s.slice(2).padStart(2, "0")}` };
  const parts = s.split(/[-_]/);
  const top = parts[0].replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");
  if (!/^[RS]/.test(top)) return { type: "unknown", code: s };
  if (top.length !== 7) return { type: "typo", code: s, message: "This code should have 7 characters, like R7KQ2M4" };
  if (!isValidTopCode(top)) return { type: "typo", code: s, message: "This code has a typing mistake. Check each letter on the label" };
  const rest = parts.slice(1);
  if (rest.length > MAX_DEPTH || rest.some((p) => !/^\d{1,2}$/.test(p) || p === "0" || p === "00")) {
    return { type: "typo", code: s, message: "The number after the dash should be two digits, like -01" };
  }
  const code = [top, ...rest.map((p) => p.padStart(2, "0"))].join("-");
  return { type: "item", code, top, depth: rest.length };
}
