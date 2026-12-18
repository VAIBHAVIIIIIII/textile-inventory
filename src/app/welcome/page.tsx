import Link from "next/link";
import { ClothStory } from "@/components/welcome/ClothStory";

export const metadata = { title: "Every roll counted" };

const FEATURES = [
  { title: "Rolls, lots and racks", body: "Every roll from a mill is kept with its lot, grade, meters and rack. Cut it, finish it or move it, and stock follows." },
  { title: "Bills the way mills send them", body: "Upload a packing list or type a hand-written bill roll by roll. Freight, GST and each supplier's rate by grade are worked out." },
  { title: "Profit, loss and cash", body: "Sales, the cost of cloth sold and running costs make a monthly profit and loss. Cash, UPI and bank balances and who owes whom sit beside it." },
  { title: "Amazon, Flipkart and Meesho", body: "Order and return reports come in with one upload. Each listing takes its meters off the right rack, and returns go back or get written off." },
  { title: "Customer queries by material", body: "WhatsApp, phone and marketplace queries are tied to the order and the cloth, so you can see which material keeps coming back." },
  { title: "Reports for the accountant", body: "Stock, GST registers, profit and loss and the cash book download as CSV for Excel or Tally." },
];

export default function Welcome() {
  return (
    <main className="story-dark min-h-screen">
      <header className="fixed inset-x-0 top-3 z-40 px-3 sm:top-4 sm:px-6">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between rounded-2xl border border-white/[0.08] bg-[#0b0d0e]/70 px-4 py-2.5 backdrop-blur-md sm:px-5">
          <div className="flex items-center gap-2.5 text-[17px] font-medium tracking-[-0.02em] text-white">
            <Mark /> RollCall
          </div>
          <nav className="flex items-center gap-1 text-[13.5px]">
            <a href="#features" className="hidden rounded-lg px-3 py-2 text-white/60 transition-colors hover:text-white sm:inline">Features</a>
            <Link href="/login" className="rounded-lg px-3 py-2 text-white/60 transition-colors hover:text-white">Sign in</Link>
            <Link href="/login" className="rounded-lg bg-white px-3.5 py-2 font-medium text-[#0b0d0e] transition-colors hover:bg-white/85">Open the demo</Link>
          </nav>
        </div>
      </header>

      <ClothStory />

      <section id="features" className="border-t border-white/[0.06]">
        <div className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8">
          <p className="flex items-center gap-2.5 font-mono text-[11px] tracking-[0.16em] text-white/55 uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34d399]" /> Features
          </p>
          <h2 className="mt-5 max-w-2xl text-[2.2rem] leading-[1.05] font-medium tracking-[-0.04em] text-white sm:text-[3rem]">
            Everything the shop runs on, <span className="text-white/40">in one place.</span>
          </h2>
          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.06] sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, n) => (
              <div key={f.title} className="bg-[#0d1011] p-7 transition-colors hover:bg-[#111517]">
                <div className="font-mono text-[11px] text-[#34d399]">{String(n + 1).padStart(2, "0")}</div>
                <h3 className="mt-4 text-lg font-medium tracking-[-0.02em] text-white">{f.title}</h3>
                <p className="mt-2 text-[14.5px] leading-relaxed text-white/55">{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-[1240px] flex-col items-start justify-between gap-6 px-5 py-16 sm:flex-row sm:items-center sm:px-8">
          <div>
            <div className="text-[1.8rem] font-medium tracking-[-0.03em] text-white sm:text-[2.2rem]">Try it with demo data.</div>
            <div className="mt-2 font-mono text-[12.5px] text-white/50">owner@demo.in / owner123 · staff@demo.in / staff123</div>
          </div>
          <Link href="/login" className="story-btn story-btn-primary">Open the demo ↗</Link>
        </div>
      </section>
      <footer className="border-t border-white/[0.06] py-6 text-center font-mono text-[11px] text-white/35">Sample data only. Mill names, roll numbers and amounts on this page are made up.</footer>
    </main>
  );
}

/** A quiet line mark for the dark page: a roll seen end-on with its cloth running off it. */
function Mark() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden className="shrink-0">
      <circle cx="8.5" cy="9" r="5.5" stroke="#fff" strokeWidth="1.6" />
      <circle cx="8.5" cy="9" r="1.6" fill="#34d399" />
      <path d="M14 9h7.5v13H8.5v-7.5" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 18h6.5M15 14.5h3.5" stroke="#34d399" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
