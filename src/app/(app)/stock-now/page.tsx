import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { mtr } from "@/lib/meters";
import { stockSummary } from "@/lib/reports";
import { PageHead } from "@/components/ui";
import { IconRacks } from "@/components/icons";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Current stock") };
}
export const dynamic = "force-dynamic";

/** Her ask (Dec 26): a place to see what's in stock now, without searching. */
export default async function Page() {
  await requireUser();
  const { lang, t } = await getT();
  const s = await stockSummary();
  const Group = ({ title, rows, href, word }: { title: string; rows: { key: string; pieces: number; cm: number }[]; href?: (k: string) => string; word?: (k: string) => string }) => {
    const max = Math.max(1, ...rows.map((r) => r.cm));
    return (
      <section className="card card-pad">
        <div className="section-title">{title}</div>
        <div className="space-y-1.5">
          {rows.map((r) => {
            const inner = (
              <>
                <span className="truncate">{word ? word(r.key) : t(r.key)}</span>
                <span className="h-2 rounded-full bg-slate-100"><span className="block h-2 rounded-full bg-put transition-all" style={{ width: `${Math.round((r.cm / max) * 100)}%` }} /></span>
                <span className="text-right tabular-nums">{r.pieces} · {mtr(r.cm)}</span>
              </>
            );
            const cls = "grid grid-cols-[8rem_1fr_6.5rem] items-center gap-2 rounded-lg px-1 py-0.5 text-sm";
            return href ? <Link key={r.key} href={href(r.key)} className={`${cls} hover:bg-slate-50`}>{inner}</Link> : <div key={r.key} className={cls}>{inner}</div>;
          })}
        </div>
      </section>
    );
  };
  const placeHref: Record<string, string> = { Racks: "racks", "Open area": "open", "Ready for dispatch": "delivery", "No location yet": "RECEIVED", "Taken out": "OUT_OF_RACK" };
  return (
    <div className="space-y-3">
      <PageHead icon={<IconRacks />} title={t("Current stock")} sub={t("{n} pieces · {m} in stock now", { n: s.pieces, m: mtr(s.cm) })} tone="bg-put" lang={lang}>
        <Link href="/stock?q=*" className="btn btn-sm">{t("See the list")}</Link>
        <a href="/api/export/stock?q=*" className="btn btn-sm">{t("Download")}</a>
      </PageHead>
      <div className="grid gap-3 lg:grid-cols-2">
        <Group title={t("Where")} rows={s.place} word={(k) => (k === "Racks" ? "Racks" : t(k))} href={(k) => (placeHref[k] ? `/stock?status=${placeHref[k]}` : "/stock?q=*")} />
        <Group title={t("Form")} rows={s.form} word={(k) => t(`k_${k}`)} href={(k) => `/stock?kind=${k}`} />
        <Group title={t("Shirting or suiting")} rows={s.cloth} href={(k) => `/stock?cloth=${k.toLowerCase()}`} />
        <Group title={t("category")} rows={s.category} href={(k) => `/stock?category=${encodeURIComponent(k)}`} />
      </div>
    </div>
  );
}
