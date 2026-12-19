import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, isSupervisor, isOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { dayRange, istDay } from "@/lib/dates";
import { FLOWS } from "@/lib/flows";
import { translate } from "@/lib/i18n";
import { Notice } from "@/components/ui";
import { HomeScan } from "@/components/HomeScan";
import {
  IconInward, IconRackIn, IconRackOut, IconScissors, IconTruck, IconReturn, IconMove, IconSearch, IconRacks, IconCalendar, IconTag, IconGear,
} from "@/components/icons";

export const dynamic = "force-dynamic";

const ICONS = { inward: IconInward, putAway: IconRackIn, takeOut: IconRackOut, cut: IconScissors, send: IconTruck, ret: IconReturn, move: IconMove };

export default async function Home({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireUser();
  const { lang, t } = await getT();
  const sp = await searchParams;
  const sup = isSupervisor(user);

  let today: { events: number; problems: number; received: number } | null = null;
  if (sup) {
    const { start, end } = dayRange(istDay());
    const [events, problems, received] = await Promise.all([
      prisma.event.count({ where: { at: { gte: start, lt: end } } }),
      prisma.event.count({ where: { at: { gte: start, lt: end }, warning: true } }),
      prisma.item.count({ where: { createdAt: { gte: start, lt: end }, depth: 0 } }),
    ]);
    today = { events, problems, received };
  }

  const Tile = ({ f }: { f: keyof typeof FLOWS }) => {
    const F = FLOWS[f];
    const Icon = ICONS[f];
    const main = translate(lang, F.k);
    const en = translate("en", F.k);
    return (
      <Link href={F.href} className={`tile ${F.tone}`}>
        <Icon className="h-10 w-10" />
        <span className="leading-tight">
          <span className="block text-2xl font-extrabold">{main}</span>
          {lang !== "en" && <span className="block text-sm font-bold opacity-80">{en}</span>}
          <span className="block text-sm font-semibold opacity-85">{translate(lang, F.sub)}</span>
        </span>
      </Link>
    );
  };

  const Small = ({ href, icon, k }: { href: string; icon: React.ReactNode; k: Parameters<typeof translate>[1] }) => (
    <Link href={href} className="flex min-h-16 items-center gap-3 rounded-2xl bg-white px-4 py-3 text-lg font-extrabold shadow-sm ring-1 ring-slate-200 hover:bg-slate-50 active:scale-[0.98]">
      <span className="text-ink">{icon}</span>
      <span className="leading-tight">{t(k)}{lang !== "en" && <span className="block text-xs font-bold text-slate-500">{translate("en", k)}</span>}</span>
    </Link>
  );

  return (
    <div className="space-y-5">
      {sp.denied && <Notice kind="error">That page is for the owner or supervisor.</Notice>}
      <HomeScan />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <Tile f="inward" />
        <Tile f="putAway" />
        <Tile f="takeOut" />
        <Tile f="cut" />
        <Tile f="send" />
        <Tile f="ret" />
        <Tile f="move" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Small href="/stock" icon={<IconSearch />} k="find" />
        <Small href="/racks" icon={<IconRacks />} k="racks" />
        {sup && <Small href="/today" icon={<IconCalendar />} k="today" />}
        {sup && <Small href="/labels" icon={<IconTag />} k="labels" />}
        {isOwner(user) && <Small href="/settings" icon={<IconGear />} k="settings" />}
      </div>
      {today && (
        <Link href="/today" className="card card-pad flex flex-wrap items-center gap-x-8 gap-y-2 hover:bg-slate-50">
          <div className="text-lg font-extrabold">{t("today")}</div>
          <div className="text-lg"><b className="tabular-nums">{today.received}</b> rolls came in</div>
          <div className="text-lg"><b className="tabular-nums">{today.events}</b> scans and entries</div>
          <div className={`text-lg ${today.problems ? "font-extrabold text-ret" : ""}`}>
            {today.problems ? `⚠ ${today.problems} to check` : "✓ No problems"}
          </div>
        </Link>
      )}
    </div>
  );
}
