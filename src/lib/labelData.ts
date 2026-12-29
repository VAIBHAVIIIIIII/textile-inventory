import "server-only";
import { prisma } from "./db";
import { parseScan } from "./codes";
import { istDay } from "./dates";
import { getSettings } from "./settings";
import type { LabelData } from "./labels";

const KIND = { ROLL: "Roll", SUITING: "Suiting", TAGA: "Lump", THAAN: "Book fold", CUT: "Small length" } as const;

/** What goes on each label. Never the mill's name or numbers. */
export async function labelData(codesParam: string): Promise<LabelData[]> {
  const raw = codesParam.split(",").map((c) => c.trim()).filter(Boolean).slice(0, 500);
  const s = await getSettings();
  const out: LabelData[] = [];
  for (const c of raw) {
    const p = parseScan(c);
    if (p.type === "rack") {
      const r = await prisma.rack.findUnique({ where: { code: p.code } });
      if (r) out.push({ type: "rack", code: r.code, godown: r.godown, name: r.name });
    } else if (p.type === "item") {
      const i = await prisma.item.findUnique({ where: { code: p.code }, include: { rack: { select: { code: true } }, inward: { select: { inwardDate: true } }, delivery: { select: { deliveryNo: true } } } });
      if (!i) continue;
      const date = istDay(i.inward?.inwardDate ?? i.createdAt).split("-").reverse().join("-");
      const dest = i.delivery && i.status !== "SENT" ? `Delivery ${i.delivery.deliveryNo}` : i.destination ? s.destinations.find((d) => d.key === i.destination)?.label ?? i.destination : null;
      if (i.depth === 0) {
        out.push({ type: "roll", code: i.code, rollNo: i.rollNo, kindLabel: KIND[i.kind], category: i.category, count: i.count, meters: i.leftCm, date, rack: i.rack?.code ?? null, destination: dest });
      } else {
        out.push({ type: "piece", code: i.code, rollNo: i.rollNo, kindLabel: KIND[i.kind], meters: i.leftCm, date, destination: dest, rack: i.rack?.code ?? null });
      }
    }
  }
  return out;
}
