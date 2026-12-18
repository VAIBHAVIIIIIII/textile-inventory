"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Item = { href: string; label: string; icon: string; ownerOnly?: boolean; badge?: number };

export function Sidebar({ items, user, shopName, logout }: {
  items: Item[]; user: { name: string; role: string }; shopName: string; logout: () => Promise<void>;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  const groups = [
    { label: "Workspace", pages: ["/"] },
    { label: "Stockroom", pages: ["/articles", "/racks", "/rolls"] },
    { label: "Trade", pages: ["/sales", "/purchases", "/parties", "/channels", "/returns", "/queries"] },
    { label: "Office", pages: ["/money", "/reports", "/users"] },
  ];
  const nav = (
    <nav aria-label="Workspace navigation" className="flex flex-1 flex-col gap-3 px-3 py-4">
      {groups.map(({ label, pages }) => {
        const links = items.filter((it) => pages.includes(it.href));
        return links.length ? (
          <div key={label}>
            <p className="nav-kicker">{label}</p>
            {links.map((it) => (
              <Link key={it.href} href={it.href} aria-current={active(it.href) ? "page" : undefined} onClick={() => setOpen(false)} className="workspace-link">
                <span className="workspace-icon" aria-hidden>{it.icon}</span>
                <span className="flex-1">{it.label}</span>
                {!!it.badge && <span className="workspace-badge">{it.badge}</span>}
              </Link>
            ))}
          </div>
        ) : null;
      })}
    </nav>
  );
  const footer = (
    <div className="workspace-user px-5 py-4 text-sm">
      <div className="font-semibold text-white">{user.name}</div>
      <div className="text-xs text-emerald-100/70">{user.role === "OWNER" ? "Owner" : "Staff"}</div>
      <form action={logout} className="mt-2">
        <button className="text-xs font-semibold text-emerald-100 underline hover:text-white">Sign out</button>
      </form>
    </div>
  );
  return (
    <>
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 text-slate-900 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(!open)} className="rounded p-1 text-xl" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} aria-controls="workspace-sidebar">☰</button>
        <span className="flex items-center gap-2 font-display text-lg font-bold"><RollMark />{shopName}</span>
        <span className="w-6" />
      </header>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside id="workspace-sidebar"
        className={`workspace-sidebar no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col transition-transform lg:visible lg:translate-x-0 ${
          open ? "visible translate-x-0" : "invisible -translate-x-full"
        }`}
      >
        <div className="workspace-user flex items-center gap-3 border-t-0 border-b px-5 py-5">
          <RollMark size={36} />
          <div className="min-w-0">
            <div className="text-xs font-bold tracking-widest text-[#eacfa1]">RollCall</div>
            <div className="truncate font-display text-base leading-tight font-semibold text-white">{shopName}</div>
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
      <rect x="4" y="10" width="26" height="20" rx="10" fill="#bd9660" />
      <path d="M17 30h19v-6H17z" fill="#54a68b" />
      <ellipse cx="30" cy="20" rx="6" ry="10" fill="#f4ddb2" />
      <ellipse cx="30" cy="20" rx="2.4" ry="4" fill="#70512d" />
      <path d="M8 14h16M8 20h16M8 26h16" stroke="#fff" strokeOpacity=".55" strokeWidth="1.5" />
    </svg>
  );
}
