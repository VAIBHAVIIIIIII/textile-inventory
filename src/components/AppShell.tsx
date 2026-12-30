"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "./lang";
import { RecentActivity } from "./RecentActivity";
import { FLOWS } from "@/lib/flows";
import {
  IconHome, IconScan, IconInward, IconRackIn, IconRackOut, IconScissors, IconTruck, IconReturn, IconMove,
  IconSearch, IconRacks, IconCalendar, IconTag, IconGear, IconMenu, IconLogout, IconX, IconRoll, IconAlert, IconActivity,
} from "./icons";

type Role = "OWNER" | "SUPERVISOR" | "STAFF";
const ROLE = { OWNER: "Owner or partner", SUPERVISOR: "Supervisor", STAFF: "Staff" } as const;
const JOB_ICON = { inward: IconInward, putAway: IconRackIn, takeOut: IconRackOut, cut: IconScissors, send: IconTruck, ret: IconReturn, move: IconMove };

/**
 * The frame around every page: a dark side menu on computers, and on phones a top bar,
 * a bottom bar for the most used pages and a menu that slides in.
 */
export function AppShell({ name, role, sup, owner, shop, logout, children }: {
  name: string; role: Role; sup: boolean; owner: boolean; shop: string;
  logout: () => Promise<void>; children: React.ReactNode;
}) {
  const { t } = useT();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [dockActivity, setDockActivity] = useState(false);
  const activityToggle = useRef<HTMLButtonElement>(null);
  const mobileActivityToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1440px)");
    const sync = () => setDockActivity(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  const closeActivity = () => {
    setActivityOpen(false);
    requestAnimationFrame(() => {
      const button = window.matchMedia("(min-width: 1024px)").matches ? activityToggle.current : mobileActivityToggle.current;
      button?.focus();
    });
  };
  useEffect(() => setOpen(false), [path]);

  const here = (href: string) => {
    const base = href.split("?")[0];
    return base === "/" ? path === "/" : path === base || path.startsWith(base + "/");
  };
  const records = [
    { href: "/dispatch", label: t("Dispatch"), Icon: IconTruck, show: true },
    { href: "/stock-now", label: t("Current stock"), Icon: IconRacks, show: true },
    { href: "/stock", label: t("find"), Icon: IconSearch, show: true },
    { href: "/racks", label: t("racks"), Icon: IconRacks, show: true },
    { href: "/sales", label: t("Sales report"), Icon: IconCalendar, show: true },
    { href: "/today", label: t("Daily report"), Icon: IconCalendar, show: sup },
    { href: "/reports/merchants", label: t("Merchant meter check"), Icon: IconAlert, show: sup },
    { href: "/labels", label: t("labels"), Icon: IconTag, show: sup },
    { href: "/manage", label: t("Manage"), Icon: IconGear, show: sup },
    { href: "/settings", label: t("settings"), Icon: IconGear, show: owner },
  ].filter((r) => r.show);

  const Menu = () => (
    <nav className="workspace-nav flex flex-1 flex-col gap-6 overflow-y-auto px-3 pb-4">
      <div className="space-y-1">
        <Link href="/" className="nav-item" aria-current={here("/") ? "page" : undefined}><IconHome className="h-5 w-5" />{t("home")}</Link>
        <Link href="/scan" className="nav-item" aria-current={here("/scan") ? "page" : undefined}><IconScan className="h-5 w-5" />{t("scanAnything")}</Link>
      </div>
      <div>
        <div className="nav-section mb-2 px-3 text-[0.6875rem] font-semibold tracking-widest text-slate-500 uppercase">{t("Floor jobs")}</div>
        <div className="space-y-1">
          {(Object.keys(FLOWS) as (keyof typeof FLOWS)[]).map((k) => {
            const F = FLOWS[k];
            const Icon = JOB_ICON[k];
            const on = here(F.href);
            return (
              <Link key={k} href={F.href} className="nav-item" aria-current={on ? "page" : undefined}>
                <span className={`chip h-7 w-7 rounded-lg ${F.tone}`}><Icon className="h-4 w-4" /></span>
                {t(F.k)}
              </Link>
            );
          })}
        </div>
      </div>
      <div>
        <div className="nav-section mb-2 px-3 text-[0.6875rem] font-semibold tracking-widest text-slate-500 uppercase">{t("Records")}</div>
        <div className="space-y-1">
          {records.map(({ href, label, Icon }) => (
            <Link key={href} href={href} className="nav-item" aria-current={here(href) ? "page" : undefined}><Icon className="h-5 w-5" />{label}</Link>
          ))}
        </div>
      </div>
    </nav>
  );

  const Brand = () => (
    <Link href="/" className="workspace-brand flex items-center gap-3">
      <span className="rollcall-mark flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"><IconRoll className="h-5 w-5" /></span>
      <span className="min-w-0 leading-tight">
        <span className="brand-word block text-[1.0625rem] font-bold tracking-tight text-white">RollCall</span>
        <span className="brand-shop block truncate text-xs text-slate-400">{shop}</span>
      </span>
    </Link>
  );

  const Me = () => (
    <div className="workspace-user m-3 flex items-center gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
      <span className="workspace-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold">{name.slice(0, 1).toUpperCase()}</span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-semibold text-white">{name}</span>
        <span className="block truncate text-xs text-slate-400">{t(ROLE[role])}</span>
      </span>
      <form action={logout}>
        <button className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white" aria-label={t("signOut")} title={t("signOut")}><IconLogout className="h-5 w-5" /></button>
      </form>
    </div>
  );

  const tabs = [
    { href: "/", label: t("home"), Icon: IconHome },
    { href: "/scan", label: t("scan"), Icon: IconScan },
    { href: "/stock", label: t("Stock"), Icon: IconSearch },
    { href: "/racks", label: t("racks"), Icon: IconRacks },
  ];

  return (
    <div className={`workspace-shell min-h-screen lg:flex ${activityOpen && dockActivity ? "activity-docked" : ""}`}>
      {/* Side menu on computers */}
      <aside className="desktop-sidebar no-print hidden w-64 shrink-0 bg-ink lg:block">
        <div className="sticky top-0 flex h-screen flex-col">
          <div className="workspace-brand-wrap px-5 pt-6 pb-6 lg:pt-4 lg:pb-4"><Brand /></div>
          <Menu />
          <Me />
        </div>
      </aside>

      {/* Top bar on phones */}
      <header className="workspace-mobile-header no-print sticky top-0 z-30 flex items-center justify-between bg-ink px-4 py-3 lg:hidden">
        <Brand />
        <div className="flex items-center gap-2">
        <button ref={mobileActivityToggle} type="button" onClick={() => setActivityOpen(true)} className="flex h-10 items-center justify-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-white ring-1 ring-white/15 hover:bg-white/10" aria-expanded={activityOpen} aria-controls={activityOpen ? "recent-activity-panel" : undefined} aria-label={t("Recent activity")}><IconActivity className="h-5 w-5" />{t("Activity")}</button>
        <button onClick={() => setOpen(true)} className="flex h-10 w-10 items-center justify-center rounded-xl text-white ring-1 ring-white/15 hover:bg-white/10" aria-label={t("Menu")}><IconMenu className="h-5 w-5" /></button>
        </div>
      </header>

      {open && (
        <div className="no-print fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="workspace-menu-drawer absolute inset-y-0 right-0 flex w-[82%] max-w-xs flex-col bg-ink shadow-2xl">
            <div className="flex items-center justify-between px-5 pt-5 pb-5">
              <Brand />
              <button onClick={() => setOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10" aria-label={t("Close")}><IconX className="h-5 w-5" /></button>
            </div>
            <Menu />
            <Me />
          </div>
        </div>
      )}

      <main className="workspace-main min-w-0 flex-1 pb-24 lg:pb-4">
        <div className="rollcall-content mx-auto max-w-6xl px-3 py-4 sm:px-6 sm:py-5 lg:max-w-[1700px] lg:px-5 lg:py-4">{children}</div>
      </main>

      {/* On a wide desktop the right panel docks; on smaller screens it is a modal drawer. */}
      <div className={`activity-rail no-print ${activityOpen && dockActivity ? "activity-rail-hidden" : ""}`}>
        <button ref={activityToggle} type="button" onClick={() => setActivityOpen(true)} className="activity-toggle" aria-expanded={activityOpen} aria-controls={activityOpen ? "recent-activity-panel" : undefined} aria-label={t("Recent activity")} title={t("Recent activity")}>
          <IconActivity className="h-5 w-5" /><span>{t("Activity")}</span>
        </button>
      </div>
      {activityOpen && <RecentActivity sup={sup} onClose={closeActivity} modal={!dockActivity} />}

      {/* Bottom bar on phones */}
      <nav className="workspace-mobile-nav no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {tabs.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={here(href) ? "page" : undefined} className="flex min-h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold text-slate-500 aria-[current=page]:text-brand">
            <Icon className="h-6 w-6" />{label}
          </Link>
        ))}
        <button onClick={() => setOpen(true)} className="flex min-h-16 flex-col items-center justify-center gap-1 text-[0.6875rem] font-semibold text-slate-500">
          <IconMenu className="h-6 w-6" />{t("More")}
        </button>
      </nav>
    </div>
  );
}
