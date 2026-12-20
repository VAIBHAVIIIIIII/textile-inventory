import { prisma } from "./db";

export type Destination = {
  key: string;
  label: string;
  refLabel: string; // what to write down, e.g. "Bill no."
  refRequired: boolean;
  watch: boolean; // show on the owner's problem list when out too long (samples)
  suiting: boolean; // offered for suiting
};

export type Settings = {
  trimCm: number; // taken off every roll at inward
  trimSuiting: boolean;
  alertDays: number; // pieces out longer than this are flagged (watched destinations)
  categories: string[];
  platforms: string[];
  dispatchTypes: string[]; // chosen when sending to dispatch
  destinations: Destination[];
  returnReasons: string[];
  kinds: { taga: string; thaan: string; cut: string };
};

export const DEFAULT_SETTINGS: Settings = {
  trimCm: 40,
  trimSuiting: true, // the client: every roll loses 0.4 m, suiting too
  alertDays: 7,
  categories: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"],
  platforms: ["Meesho", "Amazon", "Flipkart"],
  dispatchTypes: ["Transport", "Courier", "Hand delivery", "Customer pickup"],
  destinations: [
    { key: "dispatch", label: "Dispatch", refLabel: "Customer and bill no.", refRequired: true, watch: false, suiting: true },
    { key: "retail", label: "Retail", refLabel: "Bill no. (if any)", refRequired: false, watch: false, suiting: true },
    { key: "online", label: "Online", refLabel: "Order no.", refRequired: true, watch: false, suiting: true },
    { key: "sample", label: "Sample", refLabel: "Given to (person)", refRequired: true, watch: true, suiting: false },
    { key: "vadgaon", label: "Vadgaon", refLabel: "Note (if any)", refRequired: false, watch: false, suiting: true },
    { key: "other", label: "Other", refLabel: "Where and why", refRequired: true, watch: true, suiting: false },
  ],
  returnReasons: ["Customer returned", "Wrong piece sent", "Quality complaint", "Courier return (RTO)", "Sample came back", "Other"],
  kinds: { taga: "Taga (fold)", thaan: "Thaan (book fold)", cut: "Cut piece" },
};

export async function getSettings(): Promise<Settings> {
  const rows = await prisma.setting.findMany();
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) if (r.key in DEFAULT_SETTINGS) out[r.key] = r.value;
  return out as Settings;
}

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  await prisma.setting.upsert({ where: { key }, create: { key, value: value as never }, update: { value: value as never } });
}

/** "Storage" means back into a rack, so it is offered as put-away, not as a send. */
export const STORAGE_KEY = "storage";
