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
          className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
            active(it.href) ? "bg-white/15 text-white" : "text-brand-100/80 hover:bg-white/10 hover:text-white"
          }`}
        >
          <span className="w-5 text-center" aria-hidden>{it.icon}</span>
          <span className="flex-1">{it.label}</span>
          {!!it.badge && <span className="rounded-full bg-amber-400 px-1.5 text-xs font-semibold text-amber-950">{it.badge}</span>}
        </Link>
      ))}
    </nav>
  );
  const footer = (
    <div className="border-t border-white/10 px-5 py-4 text-sm">
      <div className="font-medium text-white">{user.name}</div>
      <div className="text-xs text-brand-100/70">{user.role === "OWNER" ? "Owner" : "Staff"}</div>
      <form action={logout} className="mt-2">
        <button className="text-xs text-brand-100/80 underline hover:text-white">Sign out</button>
      </form>
    </div>
  );
  return (
    <>
      <header className="no-print sticky top-0 z-30 flex items-center justify-between bg-brand-900 px-4 py-3 text-white lg:hidden">
        <button onClick={() => setOpen(!open)} className="rounded p-1 text-xl" aria-label="Menu">☰</button>
        <span className="font-semibold">{shopName}</span>
        <span className="w-6" />
      </header>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-brand-900 transition-transform lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="border-b border-white/10 px-5 py-5">
          <div className="text-xs uppercase tracking-widest text-brand-100/60">Textile inventory</div>
          <div className="mt-0.5 text-lg font-semibold text-white">{shopName}</div>
        </div>
        <div className="flex flex-1 flex-col overflow-y-auto">{nav}</div>
        {footer}
      </aside>
    </>
  );
}
