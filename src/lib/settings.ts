import { prisma } from "./db";

export type Destination = {
  key: string;
  label: string;
  refLabel: string; // what to write down, e.g. "Bill no."
  refRequired: boolean;
  watch: boolean; // show on the owner's problem list when out too long (samples)
  suiting: boolean; // offered for suiting
  store?: boolean; // a warehouse with no racks: pieces sent there are still stock
};

export type Settings = {
  trimCm: number; // the sample cut, taken off a roll at inward only when ticked for that roll
  trimSuiting: boolean; // no longer used: the sample cut is chosen roll by roll
  alertDays: number; // pieces out longer than this are flagged (watched destinations)
  categories: string[];
  platforms: string[];
  dispatchTypes: string[]; // chosen when sending to dispatch
  destinations: Destination[];
  returnReasons: string[];
  kinds: { taga: string; thaan: string; cut: string };
  printerHost: string; // a label printer on the shop Wi-Fi that takes ZPL on port 9100 (empty: print from the browser)
  printerPort: number;
};

export const DEFAULT_SETTINGS: Settings = {
  trimCm: 40,
  trimSuiting: false, // the client (Dec 26): the 0.4 m sample is cut by choice, roll by roll
  alertDays: 7,
  categories: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"],
  platforms: ["Meesho", "Amazon", "Flipkart"],
  dispatchTypes: ["Transport", "Courier", "Hand delivery", "Customer pickup"],
  destinations: [
    { key: "dispatch", label: "Dispatch", refLabel: "Customer and bill no.", refRequired: true, watch: false, suiting: true },
    { key: "retail", label: "Retail", refLabel: "Bill no. (if any)", refRequired: false, watch: false, suiting: true },
    { key: "online", label: "Online", refLabel: "Order no.", refRequired: true, watch: false, suiting: true },
    { key: "sample", label: "Sample", refLabel: "Given to (person)", refRequired: true, watch: true, suiting: false },
    { key: "vadgaon", label: "Godown 2", refLabel: "Note (if any)", refRequired: false, watch: false, suiting: true, store: true },
    { key: "discard", label: "Discard", refLabel: "Why (damaged, leftover)", refRequired: false, watch: false, suiting: true },
    { key: "other", label: "Other", refLabel: "Where and why", refRequired: true, watch: true, suiting: false },
  ],
  returnReasons: ["Customer returned", "Wrong piece sent", "Quality complaint", "Courier return (RTO)", "Sample came back", "Other"],
  kinds: { taga: "Lump", thaan: "Book fold", cut: "Small length (SL)" },
  printerHost: "",
  printerPort: 9100,
};

export async function getSettings(): Promise<Settings> {
  const rows = await prisma.setting.findMany();
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
  const s = out as Settings;
  // Saved lists from before a new destination or warehouse was added: keep their names, add what's missing.
  const saved = new Map(s.destinations.map((d) => [d.key, d]));
  const merged = DEFAULT_SETTINGS.destinations.map((d) => {
    const old = saved.get(d.key);
    return old ? { ...d, ...old, store: d.store || old.store, label: d.key === "vadgaon" && ["Vadgaon", "Warehouse 1 (Vadgaon)"].includes(old.label) ? d.label : old.label } : d;
  });
  for (const d of s.destinations) if (!merged.some((m) => m.key === d.key)) merged.push(d);
  return { ...s, destinations: merged };
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  await prisma.setting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } });
}

/** "Storage" means back into a rack, so it is offered as put-away, not as a send. */
export const STORAGE_KEY = "storage";

/** Warehouses with no racks (Vadgaon and the others): sending there keeps the piece in stock. */
export const stores = (s: Settings) => s.destinations.filter((d) => d.store);
/** Places a piece can be sent that take it out of stock (Discard included). */
export const DISCARD_KEY = "discard";
export const destLabel = (s: Settings, key: string | null | undefined) => (key ? s.destinations.find((d) => d.key === key)?.label ?? key : "");
