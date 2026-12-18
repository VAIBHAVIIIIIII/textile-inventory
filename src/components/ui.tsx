import Link from "next/link";
import { label } from "@/lib/format";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label: l, value, hint, tone = "default", href }: {
  label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "default" | "warn" | "danger" | "good"; href?: string;
}) {
  const toneCls = { default: "text-slate-900", warn: "text-accent-700", danger: "text-rani-500", good: "text-peacock-700" }[tone];
  const body = (
    <div className="card card-pad h-full transition hover:-translate-y-0.5 hover:border-brand-200">
      <div className="text-xs font-bold text-slate-500">{l}</div>
      <div className={`mt-1 font-display text-[1.3rem] leading-tight sm:text-[1.7rem] font-bold tabular-nums ${toneCls}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

const TONES: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-700", SHIPPED: "bg-sky-50 text-sky-700", DELIVERED: "bg-emerald-50 text-emerald-700",
  CANCELLED: "bg-slate-100 text-slate-500", RETURNED: "bg-rose-50 text-rose-700",
  TO_INSPECT: "bg-amber-50 text-amber-700", RESTOCKED: "bg-emerald-50 text-emerald-700", DAMAGED: "bg-rose-50 text-rose-700",
  OPEN: "bg-rose-50 text-rose-700", WAITING: "bg-amber-50 text-amber-700", CLOSED: "bg-slate-100 text-slate-500",
  SALE: "bg-emerald-50 text-emerald-700", PURCHASE: "bg-sky-50 text-sky-700",
  AMAZON: "bg-orange-50 text-orange-700", FLIPKART: "bg-blue-50 text-blue-700", MEESHO: "bg-fuchsia-50 text-fuchsia-700",
  OWNER: "bg-brand-50 text-brand-700", STAFF: "bg-slate-100 text-slate-600",
  CUSTOMER: "bg-emerald-50 text-emerald-700", SUPPLIER: "bg-sky-50 text-sky-700", BOTH: "bg-violet-50 text-violet-700",
  COURIER_RTO: "bg-slate-100 text-slate-600",
  IN_STOCK: "bg-emerald-50 text-emerald-700", CUT: "bg-amber-50 text-amber-700", FINISHED: "bg-slate-100 text-slate-500",
};

export function Badge({ value, text }: { value: string; text?: string }) {
  return <span className={`badge ${TONES[value] ?? "bg-slate-100 text-slate-600"}`}>{text ?? label(value)}</span>;
}

export function ChannelBadge({ code, name }: { code: string; name?: string }) {
  return <Badge value={code} text={name ?? label(code)} />;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-4 py-10 text-center text-sm text-slate-500">{children}</div>;
}

export function Alert({ error, notice }: { error?: string | string[]; notice?: string | string[] }) {
  const e = Array.isArray(error) ? error[0] : error;
  const n = Array.isArray(notice) ? notice[0] : notice;
  if (!e && !n) return null;
  return (
    <div className={`mb-4 rounded-lg border px-4 py-3 text-sm ${e ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
      {e || n}
    </div>
  );
}

export function Field({ label: l, children, hint, className = "" }: { label: string; children: React.ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{l}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export function Card({ title, actions, children, className = "", pad = true }: {
  title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean;
}) {
  return (
    <section className={`card min-w-0 ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5">
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      <div className={pad ? "card-pad" : ""}>{children}</div>
    </section>
  );
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="max-w-full overflow-x-auto">{children}</div>;
}

/** Simple horizontal bar for small charts in tables. */
export function Bar({ value, max, tone = "bg-brand-500" }: { value: number; max: number; tone?: string }) {
  const pct = max > 0 ? Math.max(2, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full rounded-full bg-slate-100">
      <div className={`h-2 rounded-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
