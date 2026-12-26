import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/dates";
import { mtr } from "@/lib/meters";
import { CHANNELS, monthRange, salesReport, type Channel } from "@/lib/reports";
import { PageHead, Stat } from "@/components/ui";
import { IconCalendar } from "@/components/icons";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Sales report") };
}
export const dynamic = "force-dynamic";

/** Her ask (Dec 26): a tab each for dispatch, online and retail, with counts, dates and a search. */
export default async function Page({ searchParams }: { searchParams: Promise<{ ch?: string; from?: string; to?: string; q?: string }> }) {
  await requireUser();
  const { lang, t } = await getT();
  const sp = await searchParams;
  const s = await getSettings();
  const ch: Channel = (CHANNELS as readonly string[]).includes(sp.ch ?? "") ? (sp.ch as Channel) : "dispatch";
  const def = monthRange();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(sp.from ?? "") ? sp.from! : def.from;
  const to = /^\d{4}-\d{2}-\d{2}$/.test(sp.to ?? "") ? sp.to! : def.to;
  const r = await salesReport(ch, from, to, sp.q);
  const label = (k: string) => t(s.destinations.find((d) => d.key === k)?.label ?? k);
  const qs = new URLSearchParams({ ch, from, to, ...(sp.q ? { q: sp.q } : {}) }).toString();
  const whoTitle = ch === "dispatch" ? t("By customer") : ch === "online" ? t("By site") : t("By category");
  const maxDay = Math.max(1, ...r.byDay.map((d) => d.cm));

  return (
    <div className="space-y-3">
      <PageHead icon={<IconCalendar />} title={t("Sales report")} sub={t("What went out, and when")} tone="bg-send" lang={lang}>
        <a href={`/api/export/sales?${qs}`} className="btn btn-sm">{t("Download")}</a>
      </PageHead>
      <div role="tablist" className="flex gap-1 rounded-xl bg-slate-100 p-1">
        {CHANNELS.map((c) => (
          <Link key={c} role="tab" aria-selected={c === ch} href={`/sales?${new URLSearchParams({ ch: c, from, to }).toString()}`} className={`flex-1 rounded-lg py-1.5 text-center text-sm font-semibold transition ${c === ch ? "bg-white shadow-sm" : "text-slate-600 hover:text-ink"}`}>{label(c)}</Link>
        ))}
      </div>
      <form className="card grid grid-cols-2 items-end gap-2 p-2.5 sm:grid-cols-5">
        <input type="hidden" name="ch" value={ch} />
        <label className="block"><span className="label">{t("From")}</span><input type="date" name="from" defaultValue={from} className="input input-sm" /></label>
        <label className="block"><span className="label">{t("To")}</span><input type="date" name="to" defaultValue={to} className="input input-sm" /></label>
        <label className="col-span-2 block"><span className="label">{t("Search: code, roll no., customer, bill or order no.")}</span><input name="q" defaultValue={sp.q} className="input input-sm" /></label>
        <button className="btn btn-primary btn-sm">{t("Show")}</button>
      </form>
      <div className="grid grid-cols-3 gap-2">
        <Stat label={t("Pieces")} value={r.pieces} />
        <Stat label={t("Meters")} value={mtr(r.cm)} />
        <Stat label={t("Days with sales")} value={r.byDay.length} />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="card card-pad">
          <div className="section-title">{t("By day")}</div>
          <div className="space-y-1">
            {r.byDay.map((d) => (
              <div key={d.key} className="grid grid-cols-[6.5rem_1fr_5rem] items-center gap-2 text-sm">
                <span className="text-slate-600">{fmtDate(new Date(`${d.key}T12:00:00+05:30`), lang)}</span>
                <span className="h-2 rounded-full bg-slate-100"><span className="block h-2 rounded-full bg-send transition-all" style={{ width: `${Math.round((d.cm / maxDay) * 100)}%` }} /></span>
                <span className="text-right tabular-nums">{d.pieces} · {mtr(d.cm)}</span>
              </div>
            ))}
            {!r.byDay.length && <p className="text-sm text-slate-500">{t("Nothing went out in these dates.")}</p>}
          </div>
        </section>
        <section className="card card-pad">
          <div className="section-title">{whoTitle}</div>
          <table className="tbl"><tbody>
            {r.byWho.map((w) => <tr key={w.key}><td>{t(w.key)}</td><td className="num">{w.pieces}</td><td className="num">{mtr(w.cm)}</td></tr>)}
          </tbody></table>
        </section>
      </div>
      <section className="card max-h-[60vh] overflow-auto">
        <table className="tbl">
          <thead className="sticky top-0 z-10"><tr><th>{t("Date")}</th><th>{t("Unique no")}</th><th>{t("Roll no.")}</th><th className="num">{t("Meters")}</th><th>{ch === "dispatch" ? t("Customer") : t("Reference")}</th></tr></thead>
          <tbody>
            {r.lines.map((l, i) => (
              <tr key={`${l.code}-${i}`}>
                <td className="whitespace-nowrap text-xs text-slate-500">{fmtDate(l.at, lang)}</td>
                <td><Link href={`/item/${l.code}`} className="code text-brand hover:underline">{l.code}</Link>{l.back && <span className="ml-1 text-xs text-amber-700">{t("came back")}</span>}</td>
                <td className="font-mono">{l.rollNo ?? "—"}</td>
                <td className="num">{mtr(l.cm)}</td>
                <td className="text-sm">{ch === "dispatch" ? l.customer ?? l.reference : [l.platform, l.reference].filter(Boolean).join(" · ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
