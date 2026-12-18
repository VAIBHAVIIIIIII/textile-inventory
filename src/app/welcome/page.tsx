import Link from "next/link";
import { FabricTape } from "@/components/welcome/FabricTape";

export const metadata = { title: "From the mill to the rack" };

const FEATURES = [
  { title: "Rolls, lots and racks", body: "Every roll from a mill is kept with its lot, grade, meters and rack. Cut it, finish it or move it, and stock follows." },
  { title: "Bills the way mills send them", body: "Upload a packing list or type a hand-written bill roll by roll. Freight, GST and each supplier's rate by grade are worked out." },
  { title: "Amazon, Flipkart and Meesho", body: "Order and return reports come in with one upload. Each listing takes its meters off the right rack, and returns go back or get written off." },
  { title: "Customer queries by material", body: "WhatsApp, phone and marketplace queries are tied to the order and the cloth, so you can see which material keeps coming back." },
];

export default function Welcome() {
  return (
    <main className="welcome-bg min-h-screen text-slate-200">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <div className="flex items-center gap-2 text-sm font-semibold tracking-wide text-white">
          <span className="inline-block h-3 w-6 rounded-full bg-gradient-to-r from-[#efe7d6] to-[#c9b48a]" aria-hidden />
          Textile Inventory
        </div>
        <Link href="/login" className="rounded-lg border border-white/15 px-3 py-1.5 text-sm text-white hover:bg-white/10">Sign in</Link>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-10 pt-16 sm:pt-24">
        <p className="text-xs font-medium uppercase tracking-[0.25em] text-emerald-300/80">Stock, billing and online orders for cloth shops</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight text-white sm:text-6xl">Every meter, from the mill to the rack.</h1>
        <p className="mt-5 max-w-xl text-base text-slate-400">
          Mills send cloth by the roll and bill it by the meter. This app reads their packing lists, keeps each roll on its rack, makes the GST bill, and takes marketplace orders off the same stock.
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/login" className="rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400">Open the demo</Link>
          <span className="text-sm text-slate-500">Scroll to unroll a packing list ↓</span>
        </div>
      </section>

      <FabricTape />

      <section className="mx-auto max-w-6xl px-4 py-24">
        <h2 className="text-2xl font-semibold text-white sm:text-3xl">Everything else the shop runs on</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
              <h3 className="font-semibold text-white">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{f.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-14 flex flex-col items-start justify-between gap-4 rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-6 sm:flex-row sm:items-center">
          <div>
            <div className="font-semibold text-white">Try it with demo data</div>
            <div className="text-sm text-slate-400">Sign in as owner@demo.in / owner123, or staff@demo.in / staff123.</div>
          </div>
          <Link href="/login" className="rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-emerald-950 hover:bg-emerald-400">Open the demo</Link>
        </div>
      </section>
      <footer className="border-t border-white/5 py-6 text-center text-xs text-slate-600">Sample data only. Mill names and roll numbers on this page are made up.</footer>
    </main>
  );
}
