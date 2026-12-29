import { getT } from "@/lib/lang";
import { requireUser } from "@/lib/auth";
import { labelData } from "@/lib/labelData";
import { code128Svg } from "@/lib/barcode";
import { mtr } from "@/lib/meters";
import { rackLine, type LabelData } from "@/lib/labels";
import { PrintBar } from "@/components/PrintBar";
import { getSettings } from "@/lib/settings";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Print labels") };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ codes?: string; auto?: string }> }) {
  await requireUser();
  const { t } = await getT();
  const sp = await searchParams;
  const labels = await labelData(sp.codes ?? "");
  return (
    <div>
      <style>{`
        @page roll { size: 75mm 50mm; margin: 0; }
        @page piece { size: 50mm 25mm; margin: 0; }
        .lbl { box-sizing: border-box; overflow: hidden; background: white; color: black; font-family: "Noto Sans", Arial, sans-serif; }
        .lbl svg { display: block; width: 100%; height: 100%; }
        .lbl-roll { width: 75mm; height: 50mm; padding: 2.5mm 3mm; page: roll; }
        .lbl-piece { width: 50mm; height: 25mm; padding: 1.5mm 2mm; page: piece; }
        @media screen { .lbl { outline: 1px dashed #94a3b8; box-shadow: 0 2px 8px rgba(0,0,0,.08); } }
        @media print {
          header, .no-print { display: none !important; }
          main { padding: 0 !important; margin: 0 !important; max-width: none !important; }
          .sheet { display: block !important; gap: 0 !important; }
          .lbl { break-after: page; outline: none; box-shadow: none; }
        }
      `}</style>
      <PrintBar codes={labels.map((l) => l.code)} auto={sp.auto === "1"} wifi={!!(await getSettings()).printerHost} />
      {!labels.length && <p className="text-lg">{t("No labels to print.")}</p>}
      <div className="sheet flex flex-wrap gap-4">
        {labels.map((l, i) => <Label key={`${l.code}-${i}`} l={l} />)}
      </div>
    </div>
  );
}

function Label({ l }: { l: LabelData }) {
  const svg = code128Svg(l.code);
  if (l.type === "piece") {
    return (
      <div className="lbl lbl-piece flex flex-col">
        <div style={{ height: "8.5mm" }} dangerouslySetInnerHTML={{ __html: svg }} />
        <div style={{ fontSize: "5.2mm", fontWeight: 800, fontFamily: "JetBrains Mono, monospace", lineHeight: 1.05, marginTop: "0.8mm", letterSpacing: "0.2mm" }}>{l.code}</div>
        <div style={{ fontSize: "2.7mm", fontWeight: 700, lineHeight: 1.2 }}>{l.kindLabel} · {mtr(l.meters)} · {l.date}</div>
        <div style={{ fontSize: "2.5mm", lineHeight: 1.2 }}>{[l.rollNo ? `Roll no. ${l.rollNo}` : "", l.rack ? `Location: ${l.rack}` : l.destination ? `For: ${l.destination}` : ""].filter(Boolean).join(" · ")}</div>
      </div>
    );
  }
  if (l.type === "rack") {
    return (
      <div className="lbl lbl-roll flex flex-col">
        <div style={{ height: "22mm" }} dangerouslySetInnerHTML={{ __html: svg }} />
        <div style={{ fontSize: "11mm", fontWeight: 800, fontFamily: "JetBrains Mono, monospace", lineHeight: 1.05, marginTop: "2mm" }}>{l.code}</div>
        <div style={{ fontSize: "3.2mm", fontWeight: 700 }}>{rackLine(l)}</div>
      </div>
    );
  }
  return (
    <div className="lbl lbl-roll flex flex-col">
      <div style={{ height: "15mm" }} dangerouslySetInnerHTML={{ __html: svg }} />
      <div style={{ fontSize: "8mm", fontWeight: 800, fontFamily: "JetBrains Mono, monospace", lineHeight: 1.05, marginTop: "1.2mm", letterSpacing: "0.3mm" }}>{l.code}</div>
      <div style={{ fontSize: "3.6mm", fontWeight: 800, marginTop: "1.2mm", lineHeight: 1.25 }}>
        {l.rollNo ? `Roll no. ${l.rollNo} · ` : ""}{l.kindLabel} · Cat {l.category}{l.count !== null ? ` · Count ${l.count}` : ""}
      </div>
      <div style={{ fontSize: "3.6mm", fontWeight: 700, lineHeight: 1.25 }}>{mtr(l.meters)} · In {l.date}</div>
      <div style={{ fontSize: "3.6mm", fontWeight: 700, lineHeight: 1.25 }}>{l.rack ? `Location: ${l.rack}` : l.destination ? `For: ${l.destination}` : "Location: ________"}</div>
    </div>
  );
}
