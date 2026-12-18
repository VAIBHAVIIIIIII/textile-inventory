import Link from "next/link";
import { ClothStory } from "@/components/welcome/ClothStory";
import { RollMark } from "@/components/Sidebar";

export const metadata = { title: "Every roll counted" };

const FEATURES = [
  { title: "Rolls, lots and racks", body: "Every roll from a mill is kept with its lot, grade, meters and rack. Cut it, finish it or move it, and stock follows.", c: "bg-accent-50 text-accent-700" },
  { title: "Bills the way mills send them", body: "Upload a packing list or type a hand-written bill roll by roll. Freight, GST and each supplier's rate by grade are worked out.", c: "bg-brand-50 text-brand-700" },
  { title: "Profit, loss and cash", body: "Sales, the cost of cloth sold and running costs make a monthly profit and loss. Cash, UPI and bank balances and who owes whom sit beside it.", c: "bg-peacock-50 text-peacock-700" },
  { title: "Amazon, Flipkart and Meesho", body: "Order and return reports come in with one upload. Each listing takes its meters off the right rack, and returns go back or get written off.", c: "bg-rani-50 text-rani-500" },
  { title: "Customer queries by material", body: "WhatsApp, phone and marketplace queries are tied to the order and the cloth, so you can see which material keeps coming back.", c: "bg-brand-50 text-brand-700" },
  { title: "Reports for the accountant", body: "Stock, GST registers, profit and loss and the cash book download as CSV for Excel or Tally.", c: "bg-accent-50 text-accent-700" },
];

export default function Welcome() {
  return (
    <main className="min-h-screen bg-white text-slate-800">
      <header className="fixed inset-x-0 top-0 z-40 border-b border-slate-900/5 bg-white/75 backdrop-blur">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between px-5 py-3 sm:px-8">
          <div className="flex items-center gap-2 font-display text-lg font-bold text-slate-900">
            <RollMark size={30} /> RollCall
          </div>
          <nav className="flex items-center gap-2 text-sm font-semibold">
            <a href="#features" className="hidden rounded-full px-3 py-2 text-slate-600 hover:text-slate-900 sm:inline">Features</a>
            <Link href="/login" className="rounded-full px-3 py-2 text-slate-600 hover:text-slate-900">Sign in</Link>
            <Link href="/login" className="btn btn-primary btn-sm">Open the demo</Link>
          </nav>
        </div>
      </header>

      <ClothStory />

      <section id="features" className="bg-white">
        <div className="mx-auto max-w-[1240px] px-5 py-20 sm:px-8">
          <h2 className="font-display text-3xl font-extrabold text-slate-900 sm:text-[2.6rem]">Everything the shop runs on, in one place.</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className={`rounded-3xl p-6 ${f.c}`}>
                <h3 className="font-display text-xl font-bold">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-slate-700">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-brand-600 text-white">
        <div className="mx-auto flex max-w-[1240px] flex-col items-start justify-between gap-5 px-5 py-14 sm:flex-row sm:items-center sm:px-8">
          <div>
            <div className="font-display text-2xl font-bold sm:text-3xl">Try it with demo data</div>
            <div className="mt-1 text-brand-100">Sign in as owner@demo.in / owner123, or staff@demo.in / staff123.</div>
          </div>
          <Link href="/login" className="btn border-white bg-white px-6 text-base text-brand-700 hover:bg-accent-50">Open the demo</Link>
        </div>
      </section>
      <footer className="bg-white py-6 text-center text-xs text-slate-500">Sample data only. Mill names, roll numbers and amounts on this page are made up.</footer>
    </main>
  );
}
