/** GSTIN format: 2-digit state code, PAN, entity no., Z, check char. */
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
