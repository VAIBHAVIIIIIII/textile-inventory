import { Prisma } from "@prisma/client";

export const Decimal = Prisma.Decimal;
export type Dec = Prisma.Decimal;

/** Coerce a number, string or Decimal to a Decimal (blank → 0). */
export function d(v: Prisma.Decimal | number | string | null | undefined): Prisma.Decimal {
  if (v === null || v === undefined || v === "") return new Prisma.Decimal(0);
  if (v instanceof Prisma.Decimal) return v;
  const s = typeof v === "string" ? v.replace(/[₹,\s]/g, "") : v;
  try {
    return new Prisma.Decimal(s);
  } catch {
    return new Prisma.Decimal(0);
  }
}

/** Round to 2 places (meters and rupees). */
export function r2(v: Prisma.Decimal | number | string): Prisma.Decimal {
  return d(v).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function num(v: Prisma.Decimal | number | string | null | undefined): number {
  return d(v).toNumber();
}

export function sum<T>(items: T[], pick: (t: T) => Prisma.Decimal | number | string | null | undefined) {
  return items.reduce((acc, it) => acc.plus(d(pick(it))), new Prisma.Decimal(0));
}
