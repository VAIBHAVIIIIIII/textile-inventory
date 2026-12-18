"use client";
import Link from "next/link";
import { memo, useCallback, useEffect, useRef, useState } from "react";

/**
 * The welcome page's scroll story. One strip of cloth, printed with a mill's packing list, flows
 * through six scenes: off the rolls, into the shop, under the reader, into the cash book, out to
 * the marketplaces, and back onto the rolls. Sample data only (invented mill, bills and amounts).
 *
 * Motion: scroll position is smoothed every frame (an eased follow, not a jump), and every
 * transform is written straight to the DOM from one animation loop, so nothing waits on React.
 * Each scene holds for its first 60% and glides into the next over the last 40%; the cloth itself
 * never stops flowing, because its print and the rollers move with scroll and a slow idle drift.
 */

type Roll = { roll: string; design: string; lot: string; meters: number; grade: string; rack: string };
const BILLS: { bill: string; rolls: Roll[] }[] = [
  {
    bill: "SWM26-27-0411",
    rolls: [
      { roll: "SWR100101", design: "SW2201-01", lot: "LT26/0101", meters: 62, grade: "1", rack: "R-06" },
      { roll: "SWR100102", design: "SW2201-01", lot: "LT26/0101", meters: 58, grade: "1", rack: "R-06" },
      { roll: "SWR100103", design: "SW2201-02", lot: "LT26/0102", meters: 75, grade: "1", rack: "R-06" },
      { roll: "SWR100104", design: "SW3105-01", lot: "LT26/0140", meters: 110, grade: "1", rack: "R-06" },
      { roll: "SWR100105", design: "SW3105-01", lot: "LT26/0140", meters: 96, grade: "1", rack: "R-06" },
      { roll: "SWR100106", design: "SW3105-01", lot: "LT26/0140", meters: 41, grade: "2", rack: "R-06" },
    ],
  },
  {
    bill: "SWM26-27-0412",
    rolls: [
      { roll: "SWR100201", design: "SW2201-01", lot: "LT26/0101", meters: 18, grade: "3", rack: "R-07" },
      { roll: "SWR100202", design: "SW2201-01", lot: "LT26/0101", meters: 22, grade: "3", rack: "R-07" },
      { roll: "SWR100203", design: "SW3105-01", lot: "LT26/0141", meters: 33, grade: "3", rack: "R-07" },
      { roll: "SWR100204", design: "SW3105-01", lot: "LT26/0141", meters: 27, grade: "3", rack: "R-07" },
    ],
  },
];
const ALL = BILLS.flatMap((b) => b.rolls.map((r) => ({ ...r, bill: b.bill })));
const TOTAL_M = ALL.reduce((s, r) => s + r.meters, 0);
const ORDER = new Map(ALL.map((r, n) => [r.roll, n]));

const LEDGER = [
  { who: "Wholesale order", when: "18 Dec, 1:02 PM", tag: "SALE", c: "#11a38c", v: 24600 },
  { who: "Amazon orders", when: "17 Dec, 6:40 PM", tag: "ONLINE", c: "#ef9f0a", v: 12950 },
  { who: "Mill bill SWM26-27-0411", when: "16 Dec, 11:15 AM", tag: "PURCHASE", c: "#5a55e0", v: -41200 },
  { who: "Shop rent", when: "12 Dec, 10:00 AM", tag: "RENT", c: "#e9467f", v: -9000 },
  { who: "Counter sales", when: "10 Dec, 4:25 PM", tag: "SALE", c: "#11a38c", v: 31800 },
  { who: "Salaries", when: "7 Dec, 9:30 AM", tag: "SALARY", c: "#3933a8", v: -8000 },
];
const L_IN = LEDGER.filter((l) => l.v > 0).reduce((s, l) => s + l.v, 0);
const L_OUT = -LEDGER.filter((l) => l.v < 0).reduce((s, l) => s + l.v, 0);

// Integration nodes, in the hub layer's own 640 × 420 box. The cloth feeds the box at (320, 0).
const HUB = [
  { k: "Amazon orders", note: "Order report", c: "#ef9f0a", x: 560, y: 96, dx: 34 },
  { k: "Flipkart orders", note: "Live", c: "#5a55e0", x: 606, y: 214, dx: 22 },
  { k: "Meesho reports", note: "Upload", c: "#e9467f", x: 502, y: 334, dx: 10 },
  { k: "GST invoices", note: "On every sale", c: "#11a38c", x: 312, y: 398, dx: -6 },
  { k: "Tally and CSV", note: "Month end", c: "#3933a8", x: 132, y: 322, dx: -20 },
  { k: "Customer queries", note: "By material", c: "#e9467f", x: 92, y: 196, dx: -34 },
];

type Pose = { x: number; y: number; r: number; s: number; o: number; roll: number; scan: number; hub: number };
const P = (x: number, y: number, r: number, s: number, extra: Partial<Pose> = {}): Pose => ({ x, y, r, s, o: 1, roll: 0, scan: 0, hub: 0, ...extra });
// Where the cloth sits in each scene: x and y as fractions of the stage from its centre, degrees, scale.
const DESK: Pose[] = [
  P(0.22, -0.06, 0, 0.95, { roll: 1 }),
  P(0.18, 0, -28, 1.18),
  P(-0.19, 0.02, 0, 1, { scan: 1 }),
  P(0.3, -0.44, 5, 0.6),
  P(0.12, -0.27, 0, 0.62, { hub: 1 }),
  P(-0.2, 0.02, 0, 0.95, { roll: 1 }),
];
// Narrow laptops and tablets: the text column takes more of the width, so the cloth sits further out and smaller.
const TABLET: Pose[] = [
  P(0.27, -0.04, 0, 0.8, { roll: 1 }),
  P(0.22, 0, -28, 1),
  P(-0.25, 0.02, 0, 0.85, { scan: 1 }),
  P(0.33, -0.46, 5, 0.5),
  P(0.17, -0.27, 0, 0.55, { hub: 1 }),
  P(-0.26, 0.02, 0, 0.8, { roll: 1 }),
];
const PHONE: Pose[] = [
  P(0.16, 0.28, 0, 0.55, { roll: 1 }),
  P(0.1, 0.26, -24, 0.68),
  P(0, 0.3, 0, 0.55, { scan: 1 }),
  P(0.34, -0.5, 5, 0.4, { o: 0 }),
  P(0, 0.03, 0, 0.34, { hub: 1 }),
  P(0, 0.28, 0, 0.55, { roll: 1 }),
];
const N = DESK.length;
const BG = ["#fff3cf", "#ffe6ef", "#eceeff", "#e3f6f1", "#fff1e0", "#fff3cf"];
const CLOTH_W = 250, CLOTH_H = 560, PRINT_H = 1600;

const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const easeIO = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixPose = (a: Pose, b: Pose, t: number): Pose => ({
  x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), r: mix(a.r, b.r, t), s: mix(a.s, b.s, t),
  o: mix(a.o, b.o, t), roll: mix(a.roll, b.roll, t), scan: mix(a.scan, b.scan, t), hub: mix(a.hub, b.hub, t),
});
const inr = (n: number) => "₹" + Math.round(Math.abs(n)).toLocaleString("en-IN");
const q = (n: number, step = 0.02) => Math.round(n / step) * step;

/** Scene n's words: in over the last 20% before it starts, out over 60–80% of it. No two overlap. */
function textAt(n: number, pos: number) {
  const fin = n === 0 ? 1 : easeIO(clamp((pos - (n - 0.2)) / 0.2));
  const fout = n === N - 1 ? 1 : 1 - easeIO(clamp((pos - (n + 0.6)) / 0.2));
  return { o: Math.min(fin, fout), y: fin < 1 ? (1 - fin) * 32 : -(1 - fout) * 32 };
}

export function ClothStory() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const print = useRef<HTMLDivElement>(null);
  const rollers = useRef<HTMLDivElement>(null);
  const stripes = useRef<HTMLSpanElement[]>([]);
  const scanner = useRef<HTMLDivElement>(null);
  const hubLayer = useRef<HTMLDivElement>(null);
  const bgs = useRef<HTMLDivElement[]>([]);
  const dots = useRef<HTMLSpanElement[]>([]);
  const bar = useRef<HTMLDivElement>(null);
  const scenes = useRef<HTMLElement[][]>(Array.from({ length: N }, () => []));
  // Values that change text on screen. Updated only when they actually change.
  const [v, setV] = useState({ read: 0, money: 0, hub: 0 });
  const last = useRef(v);

  const reg = useCallback((n: number) => (el: HTMLElement | null) => {
    if (el && !scenes.current[n].includes(el)) scenes.current[n].push(el);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduce = mq.matches;
    let W = 1200, H = 800;
    let target = 0, cur = -1, idle = 0, before = performance.now();
    let raf = 0, visible = true;

    const measure = () => {
      const el = root.current;
      if (!el) return;
      const span = el.offsetHeight - window.innerHeight;
      target = clamp(-el.getBoundingClientRect().top / Math.max(1, span));
    };
    const size = () => {
      if (stage.current) { W = stage.current.clientWidth; H = stage.current.clientHeight; }
    };

    const apply = (p: number) => {
      const pos = Math.min(N - 0.0001, p * N);
      const k = Math.floor(pos);
      const t = pos - k;
      const b = k < N - 1 ? easeIO(clamp((t - 0.6) / 0.4)) : 0;
      const poses = W < 820 ? PHONE : W < 1200 ? TABLET : DESK;
      const pose = mixPose(poses[k], poses[Math.min(N - 1, k + 1)], b);

      // The cloth strip
      const cx = W / 2 + pose.x * W, cy = H / 2 + pose.y * H;
      if (wrap.current) {
        wrap.current.style.transform = `translate3d(${cx - CLOTH_W / 2}px, ${cy - CLOTH_H / 2}px, 0) rotate(${pose.r}deg) scale(${pose.s})`;
        wrap.current.style.opacity = String(pose.o);
      }
      const flow = reduce ? 0 : p * 2600 + idle;
      if (print.current) print.current.style.transform = `translate3d(0, ${-(flow % PRINT_H)}px, 0)`;
      for (const s of stripes.current) if (s) s.style.transform = `translate3d(0, ${-((flow * 0.55) % 12)}px, 0)`;
      if (rollers.current) rollers.current.style.opacity = String(pose.roll);
      if (scanner.current) scanner.current.style.opacity = String(pose.scan);

      // The hub hangs from the bottom edge of the cloth, wherever that is.
      if (hubLayer.current) {
        const rad = (pose.r * Math.PI) / 180, half = (CLOTH_H / 2) * pose.s;
        const bx = cx - Math.sin(rad) * half, by = cy + Math.cos(rad) * half;
        const hs = W < 820 ? 0.5 : clamp(W / 1500, 0.62, 0.9);
        hubLayer.current.style.transform = `translate3d(${bx - 320 * hs}px, ${by - 6 * hs}px, 0) scale(${hs})`;
        hubLayer.current.style.opacity = String(pose.hub);
        hubLayer.current.style.visibility = pose.hub < 0.01 ? "hidden" : "visible";
      }

      // Background: the current colour underneath, the next one fading in on top of it.
      bgs.current.forEach((el, n) => { if (el) el.style.opacity = String(n === k ? 1 : n === k + 1 ? b : 0); });

      // Words
      scenes.current.forEach((els, n) => {
        const { o, y } = textAt(n, pos);
        for (const el of els) {
          el.style.opacity = String(o);
          el.style.transform = `translate3d(0, ${reduce ? 0 : y}px, 0)`;
          el.style.visibility = o < 0.01 ? "hidden" : "visible";
          el.setAttribute("aria-hidden", o < 0.5 ? "true" : "false");
        }
      });

      const active = b > 0.5 ? k + 1 : k;
      dots.current.forEach((el, n) => { if (el) el.dataset.on = n === active ? "1" : n < active ? "past" : "0"; });
      if (bar.current) bar.current.style.transform = `scaleX(${p})`;

      const next = {
        read: Math.round(clamp((pos - 2) / 0.55) * ALL.length),
        money: q(clamp((pos - 3) / 0.55)),
        hub: q(clamp((pos - 4) / 0.5)),
      };
      const prev = last.current;
      if (next.read !== prev.read || next.money !== prev.money || next.hub !== prev.hub) {
        last.current = next;
        setV(next);
      }
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = Math.min(0.05, (now - before) / 1000);
      before = now;
      measure();
      if (cur < 0 || reduce) cur = target;
      else {
        cur += (target - cur) * (1 - Math.exp(-dt * 7.5));
        if (Math.abs(target - cur) < 0.00004) cur = target;
      }
      if (!reduce) idle += dt * 14;
      apply(cur);
      if (visible) raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!raf) { before = performance.now(); raf = requestAnimationFrame(frame); } };

    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); }, { rootMargin: "100px" });
    if (root.current) io.observe(root.current);
    const onResize = () => { size(); start(); };
    const onMotion = () => { reduce = mq.matches; start(); };
    size();
    start();
    window.addEventListener("resize", onResize);
    mq.addEventListener("change", onMotion);
    return () => {
      io.disconnect();
      window.removeEventListener("resize", onResize);
      mq.removeEventListener("change", onMotion);
      cancelAnimationFrame(raf);
    };
  }, []);

  const read = v.read;
  const current = ALL[Math.max(0, read - 1)];
  const metersRead = ALL.slice(0, read).reduce((s, r) => s + r.meters, 0);
  const billsDone = BILLS.filter((bill) => ALL.slice(0, read).filter((r) => r.bill === bill.bill).length === bill.rolls.length).length;
  const rowsShown = v.money * (LEDGER.length + 0.6);

  return (
    <section ref={root} className="relative" style={{ height: `${N * 110 + 100}vh` }} aria-label="How cloth becomes stock and money">
      <div ref={stage} className="sticky top-0 h-[100svh] overflow-hidden">
        {BG.map((c, n) => (
          <div key={n} ref={(el) => { if (el) bgs.current[n] = el; }} className="absolute inset-0" style={{ background: c, opacity: n === 0 ? 1 : 0 }} aria-hidden />
        ))}
        <div className="story-dots" aria-hidden />
        <div className="story-glow" aria-hidden />

        {/* The hub the cloth feeds in scene 5. Behind the cloth, so the cloth runs into its box. */}
        <div ref={hubLayer} className="story-hub" style={{ opacity: 0, visibility: "hidden" }} aria-hidden>
          <svg viewBox="0 0 640 420" className="absolute inset-0 h-full w-full overflow-visible">
            {HUB.map((n, j) => {
              const sx = 320 + n.dx;
              const drawn = clamp(v.hub * (HUB.length + 1) - j);
              return (
                <g key={n.k}>
                  <path d={`M${sx} 66 C ${sx} ${n.y}, ${(sx + n.x) / 2} ${n.y}, ${n.x} ${n.y}`} fill="none" stroke="rgba(34,29,102,0.12)" strokeWidth="2" />
                  <path d={`M${sx} 66 C ${sx} ${n.y}, ${(sx + n.x) / 2} ${n.y}, ${n.x} ${n.y}`} fill="none" stroke={n.c} strokeWidth="2.5" strokeLinecap="round"
                    pathLength={100} strokeDasharray="100" strokeDashoffset={100 - drawn * 100} />
                  <circle cx={n.x} cy={n.y} r="4" fill={n.c} opacity={drawn} />
                </g>
              );
            })}
          </svg>
          <div className="hub-box"><i /><b /><b /><b /></div>
          {HUB.map((n, j) => {
            const on = clamp(v.hub * (HUB.length + 1) - j - 0.6, 0, 1);
            return (
              <div key={n.k} className="story-node" style={{ left: n.x, top: n.y, opacity: on, transform: `translate(-50%, calc(-50% + ${(1 - on) * 10}px))` }}>
                <span className="grid h-7 w-7 place-items-center rounded-lg text-[11px] font-extrabold text-white" style={{ background: n.c }}>{n.k.split(" ").map((w) => w[0]).join("").slice(0, 2)}</span>
                <span className="leading-tight">{n.k}<small>● {n.note}</small></span>
              </div>
            );
          })}
        </div>

        {/* The cloth strip, its rollers and the reader */}
        <div ref={wrap} className="story-cloth-wrap" aria-hidden>
          <div className="story-cloth">
            <div ref={print} className="story-print"><Print read={read} /></div>
          </div>
          <div ref={scanner} className="scanner" style={{ opacity: 0 }}>
            <div className="scanner-beam" />
            <div className="scanner-body"><i /><b /><b /><b /></div>
          </div>
          <div ref={rollers} className="absolute inset-0" style={{ opacity: 0 }}>
            <Roller top c="#f7b733" stripe={(el) => { if (el) stripes.current[0] = el; }} />
            <Roller c="#5a55e0" stripe={(el) => { if (el) stripes.current[1] = el; }} />
          </div>
        </div>

        {/* Words for each scene */}
        <div className="pointer-events-none absolute inset-0 mx-auto max-w-[1240px] px-5 sm:px-8">
          {/* 1. Hero */}
          <div ref={reg(0)} className="story-scene top-[13%] max-w-[600px] sm:top-[19%]">
            <Tag c="#e9467f">Stock, bills and money for cloth shops</Tag>
            <h1 className="mt-3 font-display text-[2.5rem] leading-[1] font-extrabold text-slate-900 sm:text-[4.1rem]">
              Every roll counted,<br /><span className="text-brand-500">the day it lands.</span>
            </h1>
            <p className="mt-4 max-w-md text-base text-slate-700 sm:text-lg">Read the mill&apos;s packing list, put each roll on its rack, sell by the meter or online, and see what the shop earns.</p>
            <div className="pointer-events-auto mt-6 flex flex-wrap gap-3">
              <Link href="/login" className="btn btn-primary px-5 text-base">Open the demo →</Link>
              <a href="#features" className="btn px-5 text-base">See features</a>
            </div>
          </div>
          <div ref={reg(0)} className="story-scene bottom-[7%] hidden items-end gap-8 xl:flex">
            <div className="story-card w-[300px]">
              <div className="flex justify-between font-mono text-[10px] font-bold tracking-widest text-slate-500"><span>DECEMBER SO FAR</span><span>{ALL.length} ROLLS IN</span></div>
              <div className="mt-1 font-display text-[2rem] font-bold text-slate-900">₹1,09,170</div>
              <div className="mt-2 flex h-1.5 gap-1">
                <span className="rounded-full bg-accent-400" style={{ width: "46%" }} />
                <span className="rounded-full bg-brand-500" style={{ width: "34%" }} />
                <span className="rounded-full bg-rani-500" style={{ width: "20%" }} />
              </div>
              <div className="mt-2 grid grid-cols-3 text-[11px] text-slate-600">
                <span>● Counter 46%</span><span>● Wholesale 34%</span><span>● Online 20%</span>
              </div>
            </div>
            {[["3", "marketplaces, one stock"], ["GST", "invoices and registers"], ["CSV", "for Tally or Excel"]].map(([a, b]) => (
              <div key={a}><div className="font-display text-3xl font-bold text-slate-900">{a}</div><div className="text-sm text-slate-600">{b}</div></div>
            ))}
          </div>

          {/* 2. Cloth in */}
          <div ref={reg(1)} className="story-scene top-[12%] max-w-[440px] sm:top-[19%]">
            <Tag c="#e9467f" n="01">The problem</Tag>
            <h2 className="mt-3 font-display text-[3rem] leading-none font-extrabold text-slate-900 sm:text-[5rem]">Cloth in.</h2>
            <p className="mt-5 text-base text-slate-700 sm:text-lg">Mills send PDF invoices, Excel packing lists and handwritten chits. Until someone types them in, nobody can say what is on the racks.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["PDF tax invoice", "Excel packing list", "Handwritten bill"].map((c) => <span key={c} className="story-chip">{c}</span>)}
            </div>
          </div>

          {/* 3. Reading */}
          <div ref={reg(2)} className="story-scene top-[7%] right-5 left-5 sm:top-[14%] sm:left-auto sm:right-8 sm:w-[46%]">
            <Tag c="#5a55e0" n="02">Reading the packing list</Tag>
            <h2 className="mt-3 font-display text-[2.1rem] leading-[1.04] font-extrabold text-slate-900 sm:text-[3.2rem]">
              Reads every roll,<br /><span className="text-brand-500">not only the total.</span>
            </h2>
            <div className="story-card mt-5 hidden sm:block">
              <div className="flex items-center justify-between">
                <div className="flex gap-1 font-mono text-[10px] font-bold tracking-widest">
                  <span className="rounded-md bg-brand-50 px-2 py-1 text-brand-700">FIELDS</span>
                  <span className="px-2 py-1 text-slate-400">RACK</span>
                  <span className="px-2 py-1 text-slate-400">BILL</span>
                </div>
                <span className="font-mono text-[10px] font-bold tracking-widest text-peacock-700">ROLL {read} OF {ALL.length}</span>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-x-4 gap-y-3 rounded-xl bg-slate-50 p-3 text-sm">
                {[["Roll", current.roll], ["Design", current.design], ["Lot", current.lot], ["Grade", current.grade], ["Meters", current.meters.toFixed(2)], ["Rack", current.rack]].map(([key, val]) => (
                  <div key={key}><dt className="text-xs text-slate-500">{key}</dt><dd className="font-mono font-bold tabular-nums text-slate-900">{read ? val : "·"}</dd></div>
                ))}
              </dl>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Count k="Rolls" v={String(read)} />
              <Count k="Meters" v={metersRead.toLocaleString("en-IN")} />
              <Count k="Bills checked" v={`${billsDone} of ${BILLS.length}`} good={billsDone === BILLS.length} />
            </div>
          </div>

          {/* 4. Cash book */}
          <div ref={reg(3)} className="story-scene top-[7%] max-w-[460px] sm:top-[16%]">
            <Tag c="#11a38c" n="03">Money</Tag>
            <h2 className="mt-3 font-display text-[2.1rem] leading-[1.04] font-extrabold text-slate-900 sm:text-[3.2rem]">
              Close the month<br /><span className="text-peacock-700">without the sums.</span>
            </h2>
            <p className="mt-4 hidden text-base text-slate-700 sm:block sm:text-lg">Every sale, mill bill, payout and expense lands in the cash book with its type, ready for profit and loss, or a CSV for your accountant.</p>
          </div>
          <div ref={reg(3)} className="story-scene top-[34%] right-5 left-5 sm:top-[31%] sm:left-auto sm:right-8 sm:w-[min(560px,50%)]">
            <div className="story-card p-0">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
                <span className="font-display text-lg font-bold text-slate-900">December cash book</span>
                <div className="hidden gap-1 font-mono text-[10px] font-bold tracking-widest sm:flex">
                  <span className="rounded-md bg-slate-900 px-2 py-1 text-white">ALL</span><span className="px-2 py-1 text-slate-400">IN</span><span className="px-2 py-1 text-slate-400">OUT</span>
                </div>
              </div>
              <div className="px-2 py-1">
                {LEDGER.map((l, j) => {
                  const on = clamp(rowsShown - j);
                  return (
                    <div key={l.who} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-xl px-3 py-2 sm:grid-cols-[auto_1fr_auto_auto]" style={{ opacity: 0.15 + on * 0.85, transform: `translateX(${(1 - on) * 14}px)` }}>
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.c }} />
                      <span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-900">{l.who}</span><span className="block text-[11px] text-slate-500">{l.when}</span></span>
                      <span className="hidden font-mono text-[10px] font-bold tracking-widest sm:block" style={{ color: l.c }}>{l.tag}{on > 0.95 ? " ✓" : ""}</span>
                      <span className={`text-right font-mono text-sm font-bold tabular-nums ${l.v < 0 ? "text-slate-500" : "text-slate-900"}`}>{l.v < 0 ? "− " : "+ "}{inr(l.v)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-end justify-between border-t border-slate-100 px-5 py-3">
                <span className="font-mono text-[10px] font-bold tracking-widest text-slate-500">IN {inr(L_IN * v.money)} · OUT {inr(L_OUT * v.money)}</span>
                <span className="text-right"><span className="block text-[11px] font-bold text-slate-500">Net so far</span><span className="font-display text-2xl font-bold tabular-nums text-peacock-700">{inr((L_IN - L_OUT) * v.money)}</span></span>
              </div>
            </div>
          </div>

          {/* 5. Marketplaces */}
          <div ref={reg(4)} className="story-scene top-[8%] max-w-[420px] sm:top-[17%]">
            <Tag c="#ef9f0a" n="04">Everywhere you sell</Tag>
            <h2 className="mt-3 font-display text-[2.1rem] leading-[1.04] font-extrabold text-slate-900 sm:text-[3.2rem]">
              Works with the places<br /><span className="text-accent-700">you already sell.</span>
            </h2>
            <p className="mt-4 hidden text-base text-slate-700 sm:block sm:text-lg">Orders and returns from Amazon, Flipkart and Meesho take meters off the same racks. Queries are tied to the cloth sold, and every report goes out as a CSV.</p>
          </div>

          {/* 6. Start */}
          <div ref={reg(5)} className="story-scene top-[12%] right-5 left-5 text-left sm:top-[22%] sm:left-auto sm:right-8 sm:w-[50%] sm:text-right">
            <Tag c="#5a55e0" n="05" right>Get started</Tag>
            <h2 className="mt-3 font-display text-[2.3rem] leading-[1.02] font-extrabold text-slate-900 sm:text-[3.8rem]">
              Start counting<br /><span className="text-brand-500">in five minutes.</span>
            </h2>
            <p className="mt-4 text-base text-slate-700 sm:ml-auto sm:max-w-md sm:text-lg">Upload one packing list or type one bill. The demo already has two months of sample stock, sales and money.</p>
            <div className="pointer-events-auto mt-6 flex flex-wrap gap-3 sm:justify-end">
              <Link href="/login" className="btn btn-primary px-5 text-base">Open the demo →</Link>
              <a href="#features" className="btn px-5 text-base">See features</a>
            </div>
          </div>
        </div>

        {/* Scene ticks and progress */}
        <div className="story-ticks" aria-hidden>
          {Array.from({ length: N }, (_, n) => <span key={n} ref={(el) => { if (el) dots.current[n] = el; }} data-on={n === 0 ? "1" : "0"} />)}
        </div>
        <div ref={bar} className="absolute bottom-0 left-0 h-1 w-full origin-left bg-rani-500" style={{ transform: "scaleX(0)" }} aria-hidden />
        <span className="sr-only">Sample data: {ALL.length} rolls, {TOTAL_M} m on two bills.</span>
      </div>
    </section>
  );
}

/** Three identical copies of the printed packing list, so the print can loop without a seam. */
const Print = memo(function Print({ read }: { read: number }) {
  return (
    <>
      {[0, 1, 2].map((copy) => (
        <div key={copy} className="overflow-hidden px-7 pt-6" style={{ height: PRINT_H }}>
          {BILLS.map((bill) => {
            const done = bill.rolls.every((r) => (ORDER.get(r.roll) ?? 99) < read);
            return (
              <div key={bill.bill} className="mb-6">
                <div className="text-center text-[13px] font-extrabold tracking-[0.2em]">SAMPLE WEAVING MILLS</div>
                <div className="text-center text-[10px] opacity-75">Packing list · Bill {bill.bill}</div>
                <div className="mt-2 grid grid-cols-[1.3fr_1fr_0.7fr_0.4fr] border-y border-dashed border-current/40 py-0.5 text-[9px] opacity-70">
                  <span>Roll</span><span>Design</span><span className="text-right">Meters</span><span className="text-right">Gr.</span>
                </div>
                {bill.rolls.map((r) => (
                  <div key={r.roll} className={`grid grid-cols-[1.3fr_1fr_0.7fr_0.4fr] py-[5px] text-[11px] transition-colors duration-300 ${(ORDER.get(r.roll) ?? 99) < read ? "story-read" : ""}`}>
                    <span>{r.roll}</span><span>{r.design}</span><span className="text-right">{r.meters.toFixed(2)}</span><span className="text-right">{r.grade}</span>
                  </div>
                ))}
                <div className="mt-1 flex justify-between border-t-2 border-double border-current/60 pt-1 text-[11px] font-bold">
                  <span>TOTAL · {bill.rolls.length} rolls</span><span>{bill.rolls.reduce((s, r) => s + r.meters, 0).toFixed(2)} m</span>
                </div>
                <div className="story-stamp" style={{ opacity: done ? 1 : 0, transform: done ? "none" : "scale(0.9)" }}>CHECKED ✓ RACK {bill.rolls[0].rack}</div>
                <div className="mt-3 text-center text-[10px] tracking-[0.25em] opacity-40">|||| ||| |||| || ||||| ||| ||</div>
              </div>
            );
          })}
          <div className="py-3 text-center text-[10px] tracking-[0.3em] opacity-50">· · · · · ·</div>
        </div>
      ))}
    </>
  );
});

function Roller({ top, c, stripe }: { top?: boolean; c: string; stripe: (el: HTMLSpanElement | null) => void }) {
  return (
    <div className={`roller ${top ? "roller-top" : "roller-bottom"}`} style={{ "--c": c } as React.CSSProperties}>
      <div className="roller-body"><span ref={stripe} className="roller-stripes" /></div>
      <span className="roller-cap roller-cap-l" />
      <span className="roller-cap roller-cap-r" />
    </div>
  );
}

function Tag({ c, n, right, children }: { c: string; n?: string; right?: boolean; children: React.ReactNode }) {
  return (
    <p className={`flex items-center gap-2 font-mono text-[11px] font-bold tracking-[0.18em] text-slate-600 uppercase ${right ? "sm:justify-end" : ""}`}>
      <span className="h-2 w-2 rounded-full" style={{ background: c, boxShadow: `0 0 0 4px ${c}26` }} />
      {n ? `${n} / ` : ""}{children}
    </p>
  );
}

function Count({ k, v, good }: { k: string; v: string; good?: boolean }) {
  return (
    <div className={`rounded-xl px-3 py-2 ring-1 transition-colors duration-300 ${good ? "bg-peacock-50 ring-peacock-500/30" : "bg-white/85 ring-slate-200"}`}>
      <div className="font-mono text-[10px] font-bold tracking-widest text-slate-500 uppercase">{k}</div>
      <div className={`font-display text-xl font-bold tabular-nums ${good ? "text-peacock-700" : "text-slate-900"}`}>{v}</div>
    </div>
  );
}
