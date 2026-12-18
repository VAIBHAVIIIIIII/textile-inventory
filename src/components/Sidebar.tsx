"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Item = { href: string; label: string; icon: string; ownerOnly?: boolean; badge?: number };

export function Sidebar({ items, user, shopName, logout }: {
  items: Item[]; user: { name: string; role: string }; shopName: string; logout: () => Promise<void>;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 px-3 py-4">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          onClick={() => setOpen(false)}
          className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold ${
            active(it.href) ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
          }`}
        >
          <span className={`grid h-7 w-7 place-items-center rounded-lg text-[13px] ${active(it.href) ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-500"}`} aria-hidden>{it.icon}</span>
          <span className="flex-1">{it.label}</span>
          {!!it.badge && <span className="rounded-full bg-rani-500 px-1.5 text-xs font-bold text-white">{it.badge}</span>}
        </Link>
      ))}
    </nav>
  );
  const footer = (
    <div className="border-t border-slate-100 px-5 py-4 text-sm">
      <div className="font-bold text-slate-900">{user.name}</div>
      <div className="text-xs text-slate-500">{user.role === "OWNER" ? "Owner" : "Staff"}</div>
      <form action={logout} className="mt-2">
        <button className="text-xs font-semibold text-brand-700 underline hover:text-brand-900">Sign out</button>
      </form>
    </div>
  );
  return (
    <>
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 text-slate-900 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(!open)} className="rounded p-1 text-xl" aria-label="Menu">☰</button>
        <span className="flex items-center gap-2 font-display text-lg font-bold"><RollMark />{shopName}</span>
        <span className="w-6" />
      </header>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5">
          <RollMark size={36} />
          <div className="min-w-0">
            <div className="text-xs font-bold text-rani-500">RollCall</div>
            <div className="truncate font-display text-lg leading-tight font-bold text-slate-900">{shopName}</div>
          </div>
        </div>
        <div className="flex flex-1 flex-col overflow-y-auto">{nav}</div>
        {footer}
      </aside>
    </>
  );
}

/** A small cloth roll: the app's mark. */
export function RollMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className="shrink-0">
      <rect x="4" y="10" width="26" height="20" rx="10" fill="#f7b733" />
      <path d="M17 30h19v-6H17z" fill="#e9467f" />
      <ellipse cx="30" cy="20" rx="6" ry="10" fill="#ffd77a" />
      <ellipse cx="30" cy="20" rx="2.4" ry="4" fill="#a86400" />
      <path d="M8 14h16M8 20h16M8 26h16" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" />
    </svg>
  );
}
