import { mtr } from "./meters";

export type LabelData =
  | { type: "roll"; code: string; rollNo: string | null; kindLabel: string; category: string; count: number | null; meters: number; date: string; rack: string | null; destination?: string | null }
  | { type: "piece"; code: string; rollNo: string | null; kindLabel: string; meters: number; date: string; destination: string | null; rack?: string | null }
  | { type: "rack"; code: string; godown: string; name: string | null };

/** Label sizes in mm, from the plan: roll and rack 75 x 50, pieces 50 x 25. */
export const LABEL_SIZE = { roll: [75, 50], rack: [75, 50], piece: [50, 25] } as const;

const esc = (s: string) => s.replace(/[\^~\\]/g, " ");

/** The small line under a rack or spot code. */
export function rackLine(l: { godown: string; name: string | null }) {
  if (l.name) return `OPEN AREA · ${l.name.toUpperCase()}`;
  return `LOCATION · ${l.godown === "VADGAON" ? "VADGAON" : "MAIN GODOWN"}`;
}

/**
 * ZPL for Zebra-language thermal printers at 203 dpi (8 dots per mm), for shops that print
 * straight to the printer instead of through the browser. Same fields as the browser label.
 */
export function zpl(l: LabelData): string {
  if (l.type === "rack") {
    return [
      "^XA^CI28^PW600^LL400",
      `^FO40,40^BY3^BCN,180,N,N,N^FD${esc(l.code)}^FS`,
      `^FO40,250^A0N,90,90^FD${esc(l.code)}^FS`,
      `^FO40,350^A0N,30,30^FD${esc(rackLine(l))}^FS`,
      "^XZ",
    ].join("\n");
  }
  if (l.type === "roll") {
    return [
      "^XA^CI28^PW600^LL400",
      `^FO30,25^BY2^BCN,130,N,N,N^FD${esc(l.code)}^FS`,
      `^FO30,165^A0N,64,64^FD${esc(l.code)}^FS`,
      `^FO30,245^A0N,34,34^FD${l.rollNo ? `Roll no. ${esc(l.rollNo)}  ` : ""}${esc(l.kindLabel)}  Cat ${esc(l.category)}${l.count !== null ? `  Count ${l.count}` : ""}^FS`,
      `^FO30,290^A0N,34,34^FD${esc(mtr(l.meters))}   In ${esc(l.date)}^FS`,
      `^FO30,335^A0N,34,34^FD${l.rack ? `Location: ${esc(l.rack)}` : l.destination ? `For: ${esc(l.destination)}` : "Location: ____________"}^FS`,
      "^XZ",
    ].join("\n");
  }
  return [
    "^XA^CI28^PW400^LL200",
    `^FO20,15^BY2^BCN,80,N,N,N^FD${esc(l.code)}^FS`,
    `^FO20,102^A0N,40,40^FD${esc(l.code)}^FS`,
    `^FO20,148^A0N,24,24^FD${esc(l.kindLabel)}  ${esc(mtr(l.meters))}  ${esc(l.date)}^FS`,
    `^FO20,174^A0N,22,22^FD${[l.rollNo ? `Roll no. ${esc(l.rollNo)}` : "", l.rack ? `Location: ${esc(l.rack)}` : l.destination ? `For: ${esc(l.destination)}` : ""].filter(Boolean).join("  ")}^FS`,
    "^XZ",
  ].join("\n");
}
