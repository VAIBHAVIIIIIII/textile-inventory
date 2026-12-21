import Link from "next/link";
import type { EventType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireSupervisor } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { dayRange, daysSince, fmtDate, fmtTime, istDay } from "@/lib/dates";
import { mtr } from "@/lib/meters";
import { EVENT_WORD } from "@/lib/eventWords";
import { Code, PageHead, Stat } from "@/components/ui";
import { IconAlert, IconCalendar, IconDownload } from "@/components/icons";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Daily view") };
}
export const dynamic = "force-dynamic";

type F = { from?: string; to?: string; type?: string; user?: string; category?: string; dest?: string };
const okDay = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined);

export default async function Page({ searchParams }: { searchParams: Promise<F> }) {
  await requireSupervisor();
  const { lang, t, tx } = await getT();
  const f = await searchParams;
  const s = await getSettings();
  const from = okDay(f.from) ?? istDay();
  const to = okDay(f.to) ?? from;
  const { start, end } = dayRange(from, to);
  const inRange = { at: { gte: start, lt: end } };

  const where: Prisma.EventWhereInput = {
    ...inRange,
    ...(f.type && f.type in EVENT_WORD ? { type: f.type as EventType } : {}),
    ...(f.user ? { userId: Number(f.user) || 0 } : {}),
    ...(f.category ? { item: { category: f.category } } : {}),
    ...(f.dest ? { destination: f.dest } : {}),
  };

  const [events, users, received, cutAgg, sentGroups, returns, mismatches, reprints] = await Promise.all([
    prisma.event.findMany({
      where, orderBy: { at: "desc" }, take: 1000,
      include: { item: { select: { code: true, category: true } }, user: { select: { name: true } }, fromRack: { select: { code: true } }, toRack: { select: { code: true } } },
    }),
    prisma.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.event.aggregate({ where: { ...inRange, type: "INWARD" }, _count: true, _sum: { cm: true } }),
    prisma.event.aggregate({ where: { ...inRange, type: "CUT" }, _count: true, _sum: { cm: true } }),
    prisma.event.groupBy({ by: ["destination"], where: { ...inRange, type: "SENT" }, _count: true, _sum: { cm: true } }),
    prisma.event.count({ where: { ...inRange, type: "RETURNED" } }),
    prisma.event.count({ where: { ...inRange, type: "RACK_MISMATCH" } }),
    prisma.event.count({ where: { ...inRange, type: "LABEL_REPRINTED" } }),
  ]);

  // Problems first: warnings in the range, plus pieces out too long right now.
  const watched = s.destinations.filter((d) => d.watch).map((d) => d.key);
  const overdueBefore = new Date(Date.now() - s.alertDays * 86400000);
  const [warnings, overdue] = await Promise.all([
    prisma.event.findMany({
      where: { ...inRange, warning: true }, orderBy: { at: "desc" }, take: 100,
      include: { item: { select: { code: true } }, user: { select: { name: true } }, fromRack: { select: { code: true } }, toRack: { select: { code: true } } },
    }),
    prisma.item.findMany({ where: { status: "SENT", destination: { in: watched }, sentAt: { lt: overdueBefore } }, orderBy: { sentAt: "asc" }, take: 100 }),
  ]);

  const destLabel = (k: string | null) => (k ? t(s.destinations.find((d) => d.key === k)?.label ?? k) : "—");
  const sentTotal = sentGroups.reduce((a, g) => a + g._count, 0);
  const qs = new URLSearchParams({ from, to }).toString();
  const label = from === to ? (from === istDay() ? t("Today, {date}", { date: fmtDate(start, lang) }) : fmtDate(start, lang)) : t("{a} to {b}", { a: fmtDate(start, lang), b: fmtDate(new Date(end.getTime() - 1), lang) });
  const shift = (days: number) => istDay(new Date(start.getTime() + days * 86400000 + 6 * 3600000));

  return (
    <div className="space-y-4">
      <PageHead icon={<IconCalendar className="h-8 w-8" />} k="todaySub" tone="bg-ink" lang={lang}>
        <a href={`/api/export/events?${qs}`} className="btn border-white bg-white text-ink"><IconDownload className="h-5 w-5" /> {t("Excel (CSV)")}</a>
      </PageHead>

      <form className="card card-pad flex flex-wrap items-end gap-3">
        <Link href={`/today?from=${shift(-1)}`} className="btn btn-lg">{t("← Day before")}</Link>
        <label className="block"><span className="label">{t("From")}</span><input type="date" name="from" defaultValue={from} className="input" /></label>
        <label className="block"><span className="label">{t("To")}</span><input type="date" name="to" defaultValue={to} className="input" /></label>
        <button className="btn btn-primary btn-lg">{t("Show")}</button>
        {from === to && from !== istDay() && <Link href={`/today?from=${shift(1)}`} className="btn btn-lg">{t("Next day →")}</Link>}
        <Link href="/today" className="btn btn-lg">{t("today")}</Link>
      </form>

      <h2 className="text-2xl">{label}</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label={t("Rolls received")} value={received._count} sub={mtr(received._sum.cm ?? 0)} tone="bg-indigo-50" />
        <Stat label={t("Meters cut")} value={mtr(cutAgg._sum.cm ?? 0)} sub={t("{n} pieces made", { n: cutAgg._count })} tone="bg-amber-50" />
        <Stat label={t("Pieces sent")} value={sentTotal} sub={sentGroups.map((g) => `${destLabel(g.destination)} ${g._count}`).join(" · ") || "—"} tone="bg-emerald-50" />
        <Stat label={t("Returns")} value={returns} tone="bg-pink-50" />
        <Stat label={t("Wrong rack scans")} value={mismatches} sub={reprints ? t("{n} labels reprinted", { n: reprints }) : undefined} tone={mismatches ? "bg-rose-100 text-rose-900" : "bg-white"} />
      </div>

      {(warnings.length > 0 || overdue.length > 0) ? (
        <section className="card border-2 border-rose-300 card-pad">
          <h2 className="mb-3 flex items-center gap-2 text-rose-700"><IconAlert className="h-7 w-7" /> {t("To check ({n})", { n: warnings.length + overdue.length })}</h2>
          <div className="space-y-2">
            {overdue.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-amber-50 px-3 py-2 text-lg">
                <span className="pill bg-amber-200 text-amber-900">{t("Out {n} days", { n: daysSince(i.sentAt!) })}</span>
                <Code code={i.code} />
                <span>{destLabel(i.destination)}{i.destRef ? ` · ${i.destRef}` : ""}</span>
                <span className="font-bold">{mtr(i.leftCm)}</span>
              </div>
            ))}
            {warnings.map((e) => (
              <div key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-rose-50 px-3 py-2 text-lg">
                <span className="w-20 text-sm text-slate-600">{fmtTime(e.at, lang)}</span>
                <span className={`pill ${EVENT_WORD[e.type].tone}`}>{t(EVENT_WORD[e.type].text)}</span>
                {e.item && <Code code={e.item.code} />}
                <span>{tx(e.note)}</span>
                <span className="text-slate-600">· {e.user.name}</span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="rounded-2xl bg-emerald-50 p-4 text-lg font-bold text-emerald-900 ring-2 ring-emerald-300">{t("✓ Nothing to check for these days.")}</div>
      )}

      <form className="card card-pad grid grid-cols-2 gap-3 md:grid-cols-5">
        <input type="hidden" name="from" value={from} />
        <input type="hidden" name="to" value={to} />
        <Sel name="type" label={t("Action")} value={f.type} options={[["", t("All")], ...Object.entries(EVENT_WORD).map(([k, v]) => [k, t(v.text)] as [string, string])]} />
        <Sel name="user" label={t("Staff")} value={f.user} options={[["", t("All")], ...users.map((u) => [String(u.id), u.name] as [string, string])]} />
        <Sel name="category" label={t("category")} value={f.category} options={[["", t("All")], ...s.categories.map((c) => [c, c] as [string, string])]} />
        <Sel name="dest" label={t("Destination")} value={f.dest} options={[["", t("All")], ...s.destinations.map((d) => [d.key, t(d.label)] as [string, string])]} />
        <div className="flex items-end"><button className="btn btn-primary btn-lg w-full">{t("Filter")}</button></div>
      </form>

      <section className="card overflow-x-auto">
        <div className="px-4 pt-4 text-lg font-extrabold">{t("Every entry ({n})", { n: events.length })}</div>
        <table className="tbl mt-2">
          <thead><tr><th>{t("Time")}</th><th>{t("Staff")}</th><th>{t("code")}</th><th>{t("Action")}</th><th>{t("Details")}</th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className={e.warning ? "[&>td]:bg-rose-50/70" : ""}>
                <td className="whitespace-nowrap">{from === to ? fmtTime(e.at, lang) : `${fmtDate(e.at, lang)} ${fmtTime(e.at, lang)}`}</td>
                <td className="whitespace-nowrap font-bold">{e.user.name}</td>
                <td className="text-lg">{e.item ? <Code code={e.item.code} /> : "—"}</td>
                <td><span className={`pill ${EVENT_WORD[e.type].tone}`}>{e.warning && "⚠ "}{t(EVENT_WORD[e.type].text)}</span></td>
                <td>
                  {[
                    e.cm !== null ? mtr(e.cm) : null,
                    e.fromRack && e.type !== "RACK_MISMATCH" ? t("from {rack}", { rack: e.fromRack.code }) : null,
                    e.toRack && e.type !== "RACK_MISMATCH" ? t("to {rack}", { rack: e.toRack.code }) : null,
                    e.destination ? t("to {rack}", { rack: destLabel(e.destination) }) : null,
                    tx(e.reference), tx(e.note),
                  ].filter(Boolean).join(" · ")}
                  {e.childCode && <> {t("· made")} <Code code={e.childCode} /></>}
                </td>
              </tr>
            ))}
            {!events.length && <tr><td colSpan={5} className="p-8 text-center text-lg text-slate-500">{t("No entries on these days.")}</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Sel({ name, label, value, options }: { name: string; label: string; value?: string; options: [string, string][] }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <select name={name} defaultValue={value ?? ""} className="input">
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}
