import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, isSupervisor } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { dayRange, istDay, fmtTime, fmtDate } from "@/lib/dates";
import { FLOWS } from "@/lib/flows";
import { mtr } from "@/lib/meters";
import { EVENT_WORD } from "@/lib/eventWords";
import { Notice } from "@/components/ui";
import { HomeScan } from "@/components/HomeScan";
import {
  IconInward, IconRackIn, IconRackOut, IconScissors, IconTruck, IconReturn, IconMove, IconChevron, IconAlert, IconCheck, IconSearch, IconRacks,
} from "@/components/icons";

export const dynamic = "force-dynamic";

const ICONS = { inward: IconInward, putAway: IconRackIn, takeOut: IconRackOut, cut: IconScissors, send: IconTruck, ret: IconReturn, move: IconMove };
const IN_GODOWN = ["RECEIVED", "IN_RACK", "OUT_OF_RACK", "AT_VADGAON", "RETURNED", "DAMAGED"] as const;

function greeting() {
  const h = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Kolkata" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default async function Home({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { lang, t, tx } = await getT();
  const sp = await searchParams;
  const sup = isSupervisor(user);

  let board: null | {
    pieces: number; meters: number; unracked: number; events: number; problems: number; received: number;
    recent: { id: number; type: keyof typeof EVENT_WORD; at: Date; note: string | null; user: { name: string }; item: { code: string } | null }[];
  } = null;
  if (sup) {
    const { start, end } = dayRange(istDay());
    const [stock, unracked, events, problems, received, recent] = await Promise.all([
      prisma.item.aggregate({ where: { status: { in: [...IN_GODOWN] }, leftCm: { gt: 0 } }, _count: true, _sum: { leftCm: true } }),
      prisma.item.count({ where: { status: { in: ["RECEIVED", "OUT_OF_RACK", "RETURNED"] }, leftCm: { gt: 0 } } }),
      prisma.event.count({ where: { at: { gte: start, lt: end } } }),
      prisma.event.count({ where: { at: { gte: start, lt: end }, warning: true } }),
      prisma.item.count({ where: { createdAt: { gte: start, lt: end }, depth: 0 } }),
      prisma.event.findMany({ orderBy: { at: "desc" }, take: 8, select: { id: true, type: true, at: true, note: true, user: { select: { name: true } }, item: { select: { code: true } } } }),
    ]);
    board = { pieces: stock._count, meters: stock._sum.leftCm ?? 0, unracked, events, problems, received, recent };
  }

  const Tile = ({ f }: { f: keyof typeof FLOWS }) => {
    const F = FLOWS[f];
    const Icon = ICONS[f];
    return (
      <Link href={F.href} className="tile group">
        <div className="flex items-start justify-between">
          <span className={`chip h-12 w-12 ${F.tone}`}><Icon className="h-6 w-6" /></span>
          <IconChevron className="h-5 w-5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
        </div>
        <span className="leading-tight">
          <span className="block text-lg font-bold tracking-tight sm:text-xl">{t(F.k)}</span>
          <span className="mt-1 block text-sm text-slate-500">{t(F.sub)}</span>
        </span>
      </Link>
    );
  };

  const Kpi = ({ label, value, sub, href, warn }: { label: string; value: React.ReactNode; sub?: React.ReactNode; href: string; warn?: boolean }) => (
    <Link href={href} className={`card group p-4 transition hover:border-slate-300 sm:p-5 ${warn ? "border-rose-200 bg-rose-50/60" : ""}`}>
      <div className={`text-[0.8125rem] font-medium ${warn ? "text-rose-700" : "text-slate-500"}`}>{label}</div>
      <div className={`mt-2 text-[1.75rem] font-bold leading-none tracking-tight tabular-nums ${warn ? "text-rose-700" : ""}`}>{value}</div>
      {sub && <div className="mt-1.5 text-sm text-slate-500">{sub}</div>}
    </Link>
  );

  return (
    <div className="dashboard-home space-y-8">
      {sp.denied && <Notice kind="error">{t("That page is for the owner or supervisor.")}</Notice>}

      <div className="home-intro flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-sm font-medium text-slate-500">{fmtDate(new Date(), lang)}</div>
          <h1 className="mt-1">{t(`${greeting()}, {name}`, { name: user.name.split(" ")[0] })}</h1>
        </div>
      </div>

      <div className="home-scan"><HomeScan /></div>

      {board && (
        <section className="home-kpis">
          <div className="section-title">{t("At a glance")}</div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi href="/stock" label={t("Pieces in the godown")} value={board.pieces} sub={t("{m} in stock", { m: mtr(board.meters) })} />
            <Kpi href="/stock?status=RECEIVED" label={t("Waiting for a rack")} value={board.unracked} sub={t("Not racked, out or returned")} />
            <Kpi href="/today" label={t("Today's entries")} value={board.events} sub={t("{n} rolls came in", { n: board.received })} />
            <Kpi href="/today" label={t("To check today")} value={board.problems ? board.problems : <span className="inline-flex items-center gap-2 text-emerald-600"><IconCheck className="h-7 w-7" />0</span>} sub={board.problems ? t("Wrong racks and short returns") : t("No problems")} warn={board.problems > 0} />
          </div>
        </section>
      )}

      <section className="home-jobs">
        <div className="section-title">{t("Floor jobs")}</div>
        <div className="home-job-grid grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
          {(Object.keys(FLOWS) as (keyof typeof FLOWS)[]).map((f) => <Tile key={f} f={f} />)}
          <Link href="/dispatch" className="tile group">
            <div className="flex items-start justify-between">
              <span className="chip h-12 w-12 bg-emerald-700"><IconTruck className="h-6 w-6" /></span>
              <IconChevron className="h-5 w-5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
            </div>
            <span className="leading-tight">
              <span className="block text-lg font-bold tracking-tight sm:text-xl">{t("Dispatch")}</span>
              <span className="mt-1 block text-sm text-slate-500">{t("Customer, invoice, packing list")}</span>
            </span>
          </Link>
          <Link href="/stock-now" className="tile group">
            <div className="flex items-start justify-between">
              <span className="chip h-12 w-12 bg-put"><IconRacks className="h-6 w-6" /></span>
              <IconChevron className="h-5 w-5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
            </div>
            <span className="leading-tight">
              <span className="block text-lg font-bold tracking-tight sm:text-xl">{t("Current stock")}</span>
              <span className="mt-1 block text-sm text-slate-500">{t("What's in stock now")}</span>
            </span>
          </Link>
          <Link href="/stock" className="tile group">
            <div className="flex items-start justify-between">
              <span className="chip h-12 w-12 bg-slate-700"><IconSearch className="h-6 w-6" /></span>
              <IconChevron className="h-5 w-5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
            </div>
            <span className="leading-tight">
              <span className="block text-lg font-bold tracking-tight sm:text-xl">{t("find")}</span>
              <span className="mt-1 block text-sm text-slate-500">{t("Unique no., roll no. or material no.")}</span>
            </span>
          </Link>
        </div>
      </section>

      {board && (
        <section className="home-recent">
          <div className="mb-3 flex items-center justify-between">
            <div className="section-title mb-0">{t("Recent activity")}</div>
            <Link href="/today" className="text-sm font-semibold text-brand hover:underline">{t("See all")}</Link>
          </div>
          {board.problems > 0 && (
            <Link href="/today" className="mb-3 flex items-center gap-2 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800 ring-1 ring-rose-200 ring-inset">
              <IconAlert className="h-5 w-5" />{t("{n} to check", { n: board.problems })}
            </Link>
          )}
          <div className="home-event-list card grid divide-y divide-slate-100 md:grid-cols-2 md:divide-y-0">
            {board.recent.map((e, i) => (
              <div key={e.id} className={`flex gap-3 px-5 py-4 ${i > 1 ? "md:border-t md:border-slate-100" : ""} ${i % 2 ? "md:border-l md:border-slate-100" : ""}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${EVENT_WORD[e.type].dot}`} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 text-[0.9375rem]">
                    <span className="font-semibold">{t(EVENT_WORD[e.type].text)}</span>
                    {e.item && <Link href={`/item/${e.item.code}`} className="code text-sm text-brand hover:underline">{e.item.code}</Link>}
                  </div>
                  {e.note && <div className="truncate text-sm text-slate-500">{tx(e.note)}</div>}
                  <div className="mt-0.5 text-xs text-slate-400">{e.user.name} · {fmtTime(e.at, lang)}</div>
                </div>
              </div>
            ))}
            {!board.recent.length && <div className="px-4 py-8 text-center text-slate-500">{t("Nothing yet.")}</div>}
          </div>
        </section>
      )}
    </div>
  );
}
