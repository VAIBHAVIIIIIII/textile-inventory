"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/**
 * The welcome page's scroll story. One strip of cloth, with a mill's packing list printed on it,
 * moves through five scenes as you scroll: off the rolls, into the shop, past the reader, into the
 * money, and out to the marketplaces. Sample data only (invented mill, bills and amounts).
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

const PNL = [
  { label: "Shop and wholesale sales", v: 96220 },
  { label: "Marketplace sales", v: 12950 },
  { label: "Cost of cloth sold", v: -75080 },
  { label: "Rent", v: -9000 },
  { label: "Salaries", v: -8000 },
  { label: "Fees, packing and power", v: -5400 },
];
const NET = PNL.reduce((s, l) => s + l.v, 0);
const FLOW = [
  { m: "Jul", in: 62, out: 48 }, { m: "Aug", in: 70, out: 55 }, { m: "Sep", in: 66, out: 59 },
  { m: "Oct", in: 81, out: 60 }, { m: "Nov", in: 77, out: 63 }, { m: "Dec", in: 90, out: 61 },
];
const HUB = [
  { k: "Amazon orders", c: "#ef9f0a", x: 16, y: 14 },
  { k: "Flipkart orders", c: "#5a55e0", x: 86, y: 18 },
  { k: "Meesho reports", c: "#e9467f", x: 92, y: 58 },
  { k: "GST invoices", c: "#11a38c", x: 70, y: 92 },
  { k: "Tally and CSV", c: "#3933a8", x: 22, y: 88 },
  { k: "Customer queries", c: "#e9467f", x: 6, y: 52 },
];

// Where the cloth sits in each scene, as fractions of the stage (x from centre, y from centre), degrees and scale.
type Pose = { x: number; y: number; r: number; tilt: number; s: number };
const DESK: Pose[] = [
  { x: 0.24, y: -0.1, r: 0, tilt: 0, s: 1 },
  { x: 0.2, y: -0.02, r: -30, tilt: 0, s: 1.12 },
  { x: -0.16, y: 0, r: 0, tilt: 18, s: 1 },
  { x: 0.34, y: -0.34, r: 6, tilt: 0, s: 0.7 },
  { x: 0.2, y: -0.33, r: 0, tilt: 0, s: 0.62 },
];
const PHONE: Pose[] = [
  { x: 0.2, y: 0.22, r: 0, tilt: 0, s: 0.62 },
  { x: 0.1, y: 0.2, r: -26, tilt: 0, s: 0.72 },
  { x: -0.22, y: 0.2, r: 0, tilt: 14, s: 0.6 },
  { x: 0.3, y: 0.02, r: 6, tilt: 0, s: 0.42 },
  { x: 0.3, y: 0.02, r: 0, tilt: 0, s: 0.4 },
];
const SCENES = 5;
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const ease = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const inr = (n: number) => "₹" + Math.round(Math.abs(n)).toLocaleString("en-IN");
const BG = ["#fff3cf", "#ffe6ef", "#eceeff", "#e3f6f1", "#fff3cf"];

function hexMix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(mix(v, pb[i], t))).join(",")})`;
}

export function ClothStory() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [p, setP] = useState(0);
  const [size, setSize] = useState({ w: 1200, h: 800 });
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(mq.matches);
    let raf = 0;
    const tick = () => {
      raf = 0;
      const el = root.current;
      if (!el) return;
      const span = el.offsetHeight - window.innerHeight;
      setP(clamp(-el.getBoundingClientRect().top / Math.max(1, span)));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const onResize = () => {
      if (stage.current) setSize({ w: stage.current.clientWidth, h: stage.current.clientHeight });
      onScroll();
    };
    onResize();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onResize); cancelAnimationFrame(raf); };
  }, []);

  // Scene index and how far through it we are. The last 35% of each scene blends into the next.
  const pos = p * SCENES;
  const i = Math.min(SCENES - 1, Math.floor(pos));
  const local = pos - i;
  const blend = reduce ? 0 : i < SCENES - 1 ? ease(clamp((local - 0.65) / 0.35)) : 0;
  const poses = size.w < 820 ? PHONE : DESK;
  const a = poses[i], b = poses[Math.min(SCENES - 1, i + 1)];
  const pose = { x: mix(a.x, b.x, blend), y: mix(a.y, b.y, blend), r: mix(a.r, b.r, blend), tilt: mix(a.tilt, b.tilt, blend), s: mix(a.s, b.s, blend) };
  const bg = hexMix(BG[i], BG[Math.min(SCENES - 1, i + 1)], blend);
  // How visible each scene's words are: full in its own scene, fading across the blend.
  const show = (n: number) => (n === i ? 1 - blend : n === i + 1 ? blend : 0);
  const sceneT = (n: number) => clamp(pos - n); // 0..1 through scene n, 1 after it

  // Scene 3: rolls read so far, and the roll under the reader.
  const read = Math.round(clamp(sceneT(2) / 0.8) * ALL.length);
  const current = ALL[Math.max(0, read - 1)];
  const metersRead = ALL.slice(0, read).reduce((s, r) => s + r.meters, 0);
  const billsDone = BILLS.filter((bill) => ALL.slice(0, read).filter((r) => r.bill === bill.bill).length === bill.rolls.length);
  const money = clamp(sceneT(3) / 0.7);
  const hub = clamp(sceneT(4) / 0.7);
  const clothShift = reduce ? 0 : p * 1600; // the print travels along the cloth as you scroll

  return (
    <section ref={root} className="relative" style={{ height: `${SCENES * 120 + 20}vh` }} aria-label="How cloth becomes stock and money">
      <div ref={stage} className="sticky top-0 h-[100svh] overflow-hidden" style={{ background: bg }}>
        <div className="story-dots" aria-hidden />

        {/* Rolls the cloth comes off, in the first scene */}
        <div className="story-rolls" style={{ opacity: show(0), transform: `translate(calc(-50% + ${pose.x * size.w}px), ${size.h * (size.w < 820 ? 0.86 : 0.8)}px) scale(${pose.s})` }} aria-hidden>
          <span className="roll3d" style={{ "--c": "#f7b733", "--c2": "#ffd77a", left: "-150px", top: "34px" } as React.CSSProperties} />
          <span className="roll3d" style={{ "--c": "#5a55e0", "--c2": "#a3a6fb", left: "-40px", top: "0px" } as React.CSSProperties} />
          <span className="roll3d" style={{ "--c": "#e9467f", "--c2": "#ff9fc0", left: "70px", top: "44px" } as React.CSSProperties} />
        </div>

        {/* The cloth strip */}
        <div className="story-cloth-wrap" style={{
          transform: `translate(calc(-50% + ${pose.x * size.w}px), calc(-50% + ${pose.y * size.h}px)) rotate(${pose.r}deg) perspective(900px) rotateX(${pose.tilt}deg) scale(${pose.s})`,
        }} aria-hidden>
          <div className="story-cloth">
            <div className="story-print" style={{ transform: `translateY(${-(clothShift % 1600)}px)` }}>
              {[0, 1, 2].map((copy) => (
                <div key={copy} className="h-[1600px] overflow-hidden px-7 pt-6">
                  {BILLS.map((bill) => (
                    <div key={bill.bill} className="mb-7">
                      <div className="text-center text-[13px] font-extrabold tracking-[0.2em]">SAMPLE WEAVING MILLS</div>
                      <div className="text-center text-[10px] opacity-75">Packing list · Bill {bill.bill}</div>
                      <div className="mt-2 grid grid-cols-[1.3fr_1fr_0.7fr_0.4fr] border-y border-dashed border-current/40 py-0.5 text-[9px] opacity-70">
                        <span>Roll</span><span>Design</span><span className="text-right">Meters</span><span className="text-right">Gr.</span>
                      </div>
                      {bill.rolls.map((r) => (
                        <div key={r.roll} className={`grid grid-cols-[1.3fr_1fr_0.7fr_0.4fr] py-[5px] text-[11px] ${(ORDER.get(r.roll) ?? 99) < read && i >= 2 ? "story-read" : ""}`}>
                          <span>{r.roll}</span><span>{r.design}</span><span className="text-right">{r.meters.toFixed(2)}</span><span className="text-right">{r.grade}</span>
                        </div>
                      ))}
                      <div className="mt-1 flex justify-between border-t-2 border-double border-current/60 pt-1 text-[11px] font-bold">
                        <span>TOTAL · {bill.rolls.length} rolls</span><span>{bill.rolls.reduce((s, r) => s + r.meters, 0).toFixed(2)} m</span>
                      </div>
                    </div>
                  ))}
                  <div className="py-4 text-center text-[10px] tracking-[0.3em] opacity-50">· · · · · ·</div>
                </div>
              ))}
            </div>
          </div>
          {/* Reader bar across the cloth in the third scene */}
          <div className="story-reader" style={{ opacity: show(2) }}><span>reading</span></div>
        </div>

        {/* Words for each scene */}
        <div className="pointer-events-none absolute inset-0 mx-auto max-w-[1240px] px-5 sm:px-8">
          <Scene o={show(0)} className="top-[14%] max-w-[560px] sm:top-[22%]">
            <p className="font-bold text-rani-500">Stock, bills and money for cloth shops</p>
            <h1 className="mt-2 font-display text-[2.4rem] leading-[1.02] font-extrabold text-slate-900 sm:text-[3.4rem]">Every roll counted the day it lands.</h1>
            <p className="mt-4 max-w-md text-base text-slate-700 sm:text-lg">Read the mill&apos;s packing list, put each roll on its rack, sell by the meter or online, and see what the shop earns.</p>
            <div className="pointer-events-auto mt-6 flex flex-wrap gap-3">
              <Link href="/login" className="btn btn-primary px-5 text-base">Open the demo</Link>
              <a href="#features" className="btn px-5 text-base">See features</a>
            </div>
          </Scene>

          <Scene o={show(1)} className="top-[12%] max-w-[440px] sm:top-[20%]">
            <p className="font-bold text-rani-500">The problem</p>
            <h2 className="mt-2 font-display text-[2.6rem] leading-none font-extrabold text-slate-900 sm:text-[4rem]">Cloth in.</h2>
            <p className="mt-4 text-base text-slate-700 sm:text-lg">Mills send PDF invoices, Excel packing lists and handwritten chits. Until someone types them in, nobody can say what is on the racks.</p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["PDF tax invoice", "Excel packing list", "Handwritten bill"].map((c) => <span key={c} className="story-chip">{c}</span>)}
            </div>
          </Scene>

          <Scene o={show(2)} className="top-[6%] right-5 left-5 sm:top-[16%] sm:left-auto sm:right-8 sm:w-[46%]">
            <p className="font-bold text-brand-600">Reading the packing list</p>
            <h2 className="mt-2 font-display text-[2rem] leading-[1.05] font-extrabold text-slate-900 sm:text-[3rem]">Reads every roll, not only the total.</h2>
            <div className="story-card mt-5 hidden sm:block">
              <div className="flex items-center justify-between text-xs font-bold text-slate-500"><span>Roll under the reader</span><span className="text-brand-600">{read} of {ALL.length}</span></div>
              <dl className="mt-3 grid grid-cols-3 gap-x-4 gap-y-2 text-sm">
                {[["Roll", current.roll], ["Design", current.design], ["Lot", current.lot], ["Grade", current.grade], ["Meters", current.meters.toFixed(2)], ["Rack", current.rack]].map(([k, v]) => (
                  <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-bold tabular-nums text-slate-900">{read ? v : "·"}</dd></div>
                ))}
              </dl>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <Count k="Rolls" v={String(read)} />
              <Count k="Meters" v={metersRead.toLocaleString("en-IN")} />
              <Count k="Bills checked" v={`${billsDone.length} of ${BILLS.length}`} />
            </div>
            <div className="mt-3 space-y-1.5">
              {billsDone.map((bill) => (
                <div key={bill.bill} className="story-ok">✓ Bill {bill.bill}: {bill.rolls.length} rolls, {bill.rolls.reduce((s, r) => s + r.meters, 0)} m, the same as the mill&apos;s total</div>
              ))}
            </div>
          </Scene>

          <Scene o={show(3)} className="top-[5%] right-5 left-5 grid gap-5 sm:top-[14%] lg:grid-cols-[1fr_1.05fr] lg:items-start">
            <div className="max-w-[440px]">
              <p className="font-bold text-peacock-700">Money</p>
              <h2 className="mt-2 font-display text-[2rem] leading-[1.05] font-extrabold text-slate-900 sm:text-[3rem]">Know what you earned this month.</h2>
              <p className="mt-3 hidden text-base text-slate-700 sm:block sm:text-lg">Counter and marketplace sales, the cost of the cloth you sold, rent, salaries and fees, in one profit and loss. Money in and out, and who owes you, beside it.</p>
            </div>
            <div className="story-card w-full max-w-[460px] lg:mt-24">
              <div className="flex items-baseline justify-between"><span className="font-display text-lg font-bold">December</span><span className="text-xs text-slate-500">without GST</span></div>
              <div className="mt-2 space-y-1.5 text-sm">
                {PNL.map((l) => (
                  <div key={l.label} className="flex justify-between gap-3">
                    <span className="text-slate-600">{l.label}</span>
                    <span className={`tabular-nums ${l.v < 0 ? "text-slate-500" : "font-semibold"}`}>{l.v < 0 ? "− " : ""}{inr(l.v * money)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl bg-brand-600 px-3 py-2 text-white">
                <span className="font-bold">Net profit</span><span className="font-display text-xl font-bold tabular-nums">{inr(NET * money)}</span>
              </div>
              <div className="mt-4 flex h-16 items-end gap-2" aria-hidden>
                {FLOW.map((f) => (
                  <div key={f.m} className="flex flex-1 flex-col items-center gap-1">
                    <div className="flex h-12 w-full items-end justify-center gap-0.5">
                      <span className="w-2 rounded-t bg-peacock-500" style={{ height: `${f.in * money}%` }} />
                      <span className="w-2 rounded-t bg-accent-400" style={{ height: `${f.out * money}%` }} />
                    </div>
                    <span className="text-[10px] text-slate-500">{f.m}</span>
                  </div>
                ))}
              </div>
            </div>
          </Scene>

          <Scene o={show(4)} className="top-[5%] right-5 left-5 grid gap-4 sm:top-[14%] lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div className="max-w-[440px]">
              <p className="font-bold text-accent-700">Everywhere you sell</p>
              <h2 className="mt-2 font-display text-[2rem] leading-[1.05] font-extrabold text-slate-900 sm:text-[3rem]">Works with the places you already sell.</h2>
              <p className="mt-3 text-base text-slate-700 sm:text-lg">Orders and returns from Amazon, Flipkart and Meesho take meters off the same racks. Queries are tied to the cloth sold, and every report goes out as a CSV for Tally or your accountant.</p>
              <div className="pointer-events-auto mt-5"><Link href="/login" className="btn btn-primary px-5 text-base">Open the demo</Link></div>
            </div>
            <div className="relative mx-auto aspect-[1.25] w-full max-w-[520px]" aria-hidden>
              <svg viewBox="0 0 100 80" className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
                {HUB.map((n, k) => (
                  <path key={n.k} d={`M50 40 Q ${(50 + n.x) / 2} ${n.y * 0.8 > 40 ? 40 : n.y * 0.8} ${n.x} ${n.y * 0.8}`} fill="none" stroke={n.c} strokeWidth="0.5"
                    strokeDasharray="100" strokeDashoffset={100 - clamp(hub * HUB.length - k) * 100} pathLength={100} />
                ))}
              </svg>
              <div className="absolute left-1/2 top-1/2 grid h-24 w-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-3xl bg-white shadow-lg ring-1 ring-slate-200">
                <span className="roll3d roll3d-sm" style={{ "--c": "#5a55e0", "--c2": "#a3a6fb", position: "relative" } as React.CSSProperties} />
              </div>
              {HUB.map((n, k) => (
                <div key={n.k} className="story-node" style={{ left: `${n.x}%`, top: `${n.y}%`, opacity: clamp(hub * HUB.length - k + 0.3), "--c": n.c } as React.CSSProperties}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: n.c }} />{n.k}
                </div>
              ))}
            </div>
          </Scene>
        </div>

        {/* Scene dots and progress */}
        <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-2" aria-hidden>
          {Array.from({ length: SCENES }, (_, n) => (
            <span key={n} className={`h-2 rounded-full transition-all ${n === (blend > 0.5 ? i + 1 : i) ? "w-6 bg-slate-900" : "w-2 bg-slate-900/25"}`} />
          ))}
        </div>
        <div className="absolute bottom-0 left-0 h-1 bg-rani-500" style={{ width: `${p * 100}%` }} />
        <span className="sr-only">Sample data: {ALL.length} rolls, {TOTAL_M} m on two bills.</span>
      </div>
    </section>
  );
}

function Scene({ o, className, children }: { o: number; className: string; children: React.ReactNode }) {
  return (
    <div className={`absolute ${className}`} style={{ opacity: o, transform: `translateY(${(1 - o) * 24}px)`, visibility: o < 0.02 ? "hidden" : "visible" }} aria-hidden={o < 0.5}>
      {children}
    </div>
  );
}

function Count({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl bg-white/80 p-2.5 ring-1 ring-slate-200">
      <div className="text-[11px] font-bold text-slate-500">{k}</div>
      <div className="font-display text-xl font-bold tabular-nums text-slate-900">{v}</div>
    </div>
  );
}
