"use client";
import Link from "next/link";
import { memo, useCallback, useEffect, useRef, useState } from "react";

/**
 * The welcome page's scroll story. One long strip of paper, printed with mill bills and packing
 * lists, moves through six scenes: over the rollers, across the screen, under the reader, into the
 * ledger, into the hub that sends stock to the marketplaces, and back over the rollers.
 * Sample data only (invented mills, bills and amounts).
 *
 * Motion: scroll position is smoothed every frame (an eased follow, not a jump), and every
 * transform is written straight to the DOM from one animation loop, so nothing waits on React.
 * Each scene holds for its first 60% and glides into the next over the last 40%; the paper never
 * stops moving, because its print and the rollers move with scroll and a slow idle drift.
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
  { who: "Wholesale order", when: "18 Dec, 1:02 PM", tag: "SALE", c: "#34d399", v: 24600 },
  { who: "Amazon orders", when: "17 Dec, 6:40 PM", tag: "ONLINE", c: "#f59e0b", v: 12950 },
  { who: "Mill bill SWM26-27-0411", when: "16 Dec, 11:15 AM", tag: "PURCHASE", c: "#818cf8", v: -41200 },
  { who: "Shop rent", when: "12 Dec, 10:00 AM", tag: "RENT", c: "#fb7185", v: -9000 },
  { who: "Counter sales", when: "10 Dec, 4:25 PM", tag: "SALE", c: "#34d399", v: 31800 },
  { who: "Salaries", when: "7 Dec, 9:30 AM", tag: "SALARY", c: "#a78bfa", v: -8000 },
];
const L_IN = LEDGER.filter((l) => l.v > 0).reduce((s, l) => s + l.v, 0);
const L_OUT = -LEDGER.filter((l) => l.v < 0).reduce((s, l) => s + l.v, 0);

// Filler bills printed between the two packing lists, so the strip reads like a real day's paper.
const FILLER = [
  { mill: "DEMO SILK HOUSE", tag: "SILK", c: "#8b5cf6", when: "14/12/26 16:02", bill: "0388", lines: [["Banarasi silk 44in", "24.00"], ["Crepe silk 44in", "36.50"], ["Satin lining 58in", "40.00"]], total: "₹38,410" },
  { mill: "MODEL COTTON CO.", tag: "COTTON", c: "#10b981", when: "15/12/26 10:21", bill: "1207", lines: [["Cotton poplin 58in", "120.00"], ["Cambric 44in", "85.00"]], total: "₹27,880" },
  { mill: "TEST DENIM WORKS", tag: "DENIM", c: "#3b82f6", when: "15/12/26 18:47", bill: "0074", lines: [["Denim 10oz 58in", "150.00"], ["Denim 12oz 58in", "90.00"], ["Stretch denim", "60.00"]], total: "₹61,500" },
  { mill: "SAMPLE LINEN MILL", tag: "LINEN", c: "#f59e0b", when: "17/12/26 12:09", bill: "0931", lines: [["Pure linen 58in", "45.00"], ["Linen blend 58in", "70.00"]], total: "₹34,650" },
  { mill: "SAMPLE RAYON TRADERS", tag: "RAYON", c: "#ec4899", when: "18/12/26 09:30", bill: "2210", lines: [["Rayon print 44in", "110.00"], ["Rayon slub 44in", "65.00"]], total: "₹19,250" },
];

// Integration nodes, in the hub layer's own box. The paper enters the reader's top at (320, 0).
const HUB = [
  { k: "Tally export", note: "Two-way", c: "#34d399", x: 470, y: -150, dx: 30 },
  { k: "Amazon orders", note: "Live", c: "#60a5fa", x: 575, y: -6, dx: 20 },
  { k: "Flipkart orders", note: "Nightly", c: "#fbbf24", x: 530, y: 150, dx: 10 },
  { k: "Meesho reports", note: "On upload", c: "#f9a8d4", x: 420, y: 270, dx: 0 },
  { k: "Excel and CSV", note: "Any time", c: "#e5e7eb", x: 150, y: 240, dx: -14 },
  { k: "GST invoices", note: "On every sale", c: "#c4b5fd", x: 95, y: 108, dx: -28 },
];

type Pose = { x: number; y: number; r: number; s: number; o: number; roll: number; scan: number; hub: number };
const P = (x: number, y: number, r: number, s: number, extra: Partial<Pose> = {}): Pose => ({ x, y, r, s, o: 1, roll: 0, scan: 0, hub: 0, ...extra });
// Where the cloth sits in each scene: x and y as fractions of the stage from its centre, degrees, scale.
const DESK: Pose[] = [
  P(0.2, 0, 0, 0.9, { roll: 1 }),
  P(0.18, 0, -28, 1.1),
  P(-0.19, 0.02, 0, 0.95, { scan: 1 }),
  P(0.3, -0.47, 5, 0.5),
  P(0.1, -0.4, 0, 0.55, { hub: 1 }),
  P(-0.2, 0, 0, 0.9, { roll: 1 }),
];
// Narrow laptops and tablets: the text column takes more of the width, so the paper sits further out and smaller.
const TABLET: Pose[] = [
  P(0.27, 0, 0, 0.78, { roll: 1 }),
  P(0.22, 0, -28, 0.95),
  P(-0.25, 0.02, 0, 0.82, { scan: 1 }),
  P(0.33, -0.48, 5, 0.42),
  P(0.17, -0.4, 0, 0.5, { hub: 1 }),
  P(-0.26, 0, 0, 0.78, { roll: 1 }),
];
const PHONE: Pose[] = [
  P(0.16, 0.3, 0, 0.45, { roll: 1 }),
  P(0.1, 0.28, -24, 0.55),
  P(0, 0.32, 0, 0.45, { scan: 1 }),
  P(0.34, -0.6, 5, 0.3, { o: 0 }),
  P(0, 0.05, 0, 0.3, { hub: 1 }),
  P(0, 0.3, 0, 0.45, { roll: 1 }),
];
const N = DESK.length;
const BG = ["#0b0d0e", "#0d0c0f", "#0a0e0d", "#0b0d0e", "#0d0d0b", "#0b0d0e"];
// Where the soft green light sits in each scene, as % of the stage.
const GLOW: [number, number][] = [[64, 46], [70, 52], [28, 52], [72, 34], [60, 48], [30, 50]];
const CLOTH_W = 250, CLOTH_H = 1000, PRINT_H = 1520;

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
  const glow = useRef<HTMLDivElement>(null);
  const rollersFront = useRef<HTMLDivElement>(null);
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

      // The paper strip
      const cx = W / 2 + pose.x * W, cy = H / 2 + pose.y * H;
      if (wrap.current) {
        wrap.current.style.transform = `translate3d(${cx - CLOTH_W / 2}px, ${cy - CLOTH_H / 2}px, 0) rotate(${pose.r}deg) scale(${pose.s})`;
        wrap.current.style.opacity = String(pose.o);
      }
      const flow = reduce ? 0 : p * 2600 + idle;
      if (print.current) print.current.style.transform = `translate3d(0, ${-(flow % PRINT_H)}px, 0)`;
      for (const s of stripes.current) if (s) s.style.transform = `translate3d(0, ${-((flow * 0.55) % 12)}px, 0)`;
      if (rollers.current) rollers.current.style.opacity = String(pose.roll);
      if (rollersFront.current) rollersFront.current.style.opacity = String(pose.roll);
      if (scanner.current) scanner.current.style.opacity = String(pose.scan);

      // The reader box sits on the bottom edge of the paper, wherever that is.
      if (hubLayer.current) {
        const rad = (pose.r * Math.PI) / 180, half = (CLOTH_H / 2) * pose.s;
        const bx = cx - Math.sin(rad) * half, by = cy + Math.cos(rad) * half;
        const hs = W < 820 ? 0.5 : clamp(W / 1500, 0.62, 0.9);
        hubLayer.current.style.transform = `translate3d(${bx - 320 * hs}px, ${by - 46 * hs}px, 0) scale(${hs})`;
        hubLayer.current.style.opacity = String(pose.hub);
        hubLayer.current.style.visibility = pose.hub < 0.01 ? "hidden" : "visible";
      }

      // Background: the current colour underneath, the next one fading in on top of it.
      if (glow.current) {
        const g0 = GLOW[k], g1 = GLOW[Math.min(N - 1, k + 1)];
        glow.current.style.transform = `translate3d(${(mix(g0[0], g1[0], b) / 100) * W - 450}px, ${(mix(g0[1], g1[1], b) / 100) * H - 450}px, 0)`;
      }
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
  const h = "font-medium tracking-[-0.045em] text-white";

  return (
    <section ref={root} className="story-dark relative" style={{ height: `${N * 110 + 100}vh` }} aria-label="How a mill bill becomes stock and money">
      <div ref={stage} className="sticky top-0 h-[100svh] overflow-hidden">
        {BG.map((c, n) => (
          <div key={n} ref={(el) => { if (el) bgs.current[n] = el; }} className="absolute inset-0" style={{ background: c, opacity: n === 0 ? 1 : 0 }} aria-hidden />
        ))}
        <div ref={glow} className="story-glow" aria-hidden />
        <div className="story-grid" aria-hidden />

        {/* The paper strip, the rollers it runs over, and the reader */}
        <div ref={wrap} className="story-cloth-wrap" aria-hidden>
          <div ref={rollers} className="absolute inset-0" style={{ opacity: 0 }}>
            <Roller at={0.3} stripe={(el) => { if (el) stripes.current[0] = el; }} />
            <Roller at={0.64} green stripe={(el) => { if (el) stripes.current[1] = el; }} />
          </div>
          <div className="paper">
            <div ref={print} className="story-print"><Print read={read} /></div>
          </div>
          <div ref={rollersFront} className="absolute inset-0" style={{ opacity: 0 }}>
            <span className="paper-bend" style={{ top: "30%" }} />
            <span className="paper-bend" style={{ top: "64%" }} />
          </div>
          <div ref={scanner} className="scanner" style={{ opacity: 0 }}>
            <div className="scanner-beam" />
            <div className="scanner-body"><i /><b /><b /><b /></div>
          </div>
        </div>

        {/* The reader box the paper runs into in scene 5, with lines out to where the shop sells */}
        <div ref={hubLayer} className="story-hub" style={{ opacity: 0, visibility: "hidden" }} aria-hidden>
          <svg viewBox="0 0 640 420" className="absolute inset-0 h-full w-full overflow-visible">
            {HUB.map((n, j) => {
              const sx = 320 + n.dx;
              const drawn = clamp(v.hub * (HUB.length + 1) - j);
              const d = `M${sx} 92 C ${sx} ${n.y}, ${(sx + n.x) / 2} ${n.y}, ${n.x} ${n.y}`;
              return (
                <g key={n.k}>
                  <path d={d} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="1.2" />
                  <path d={d} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" strokeLinecap="round" pathLength={100} strokeDasharray="100" strokeDashoffset={100 - drawn * 100} />
                  <circle cx={(sx + n.x) / 2} cy={n.y} r="2.6" fill="#34d399" opacity={drawn} />
                </g>
              );
            })}
          </svg>
          <div className="hub-box"><div className="hub-top" /><div className="hub-front"><i /><b /><b /><b /><b /></div><div className="hub-base" /></div>
          {HUB.map((n, j) => {
            const on = clamp(v.hub * (HUB.length + 1) - j - 0.6, 0, 1);
            return (
              <div key={n.k} className="story-node" style={{ left: n.x, top: n.y, opacity: on, transform: `translate(-50%, calc(-50% + ${(1 - on) * 10}px))` }}>
                <span className="grid h-7 w-7 place-items-center rounded-md font-mono text-[10px] font-bold text-[#0b0d0e]" style={{ background: n.c }}>{n.k.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
                <span className="leading-tight">{n.k}<small>● {n.note.toUpperCase()}</small></span>
              </div>
            );
          })}
        </div>

        {/* Words for each scene */}
        <div className="pointer-events-none absolute inset-0 mx-auto max-w-[1240px] px-5 sm:px-8">
          {/* 1. Hero */}
          <div ref={reg(0)} className="story-scene top-[13%] max-w-[640px] sm:top-[17%]">
            <Tag>Stock and billing app for cloth shops</Tag>
            <h1 className={`mt-5 text-[2.7rem] leading-[1] sm:text-[4.8rem] ${h}`}>
              Every roll counted,<br /><span className="text-white/40">the day it lands.</span>
            </h1>
            <p className="mt-6 max-w-[420px] text-[15px] leading-relaxed text-white/60 sm:text-base">RollCall reads each mill bill the moment it arrives, puts every roll on its rack, and writes it to your books. No registers, no month-end rush.</p>
            <div className="pointer-events-auto mt-7 flex flex-wrap gap-3">
              <Link href="/login" className="story-btn story-btn-primary">Open the demo ↗</Link>
              <a href="#features" className="story-btn">See features</a>
            </div>
          </div>
          <div ref={reg(0)} className="story-scene bottom-[6%] hidden items-end gap-14 xl:flex">
            <div className="story-card w-[300px]">
              <div className="flex justify-between font-mono text-[10px] tracking-[0.14em] text-white/45"><span>DECEMBER, LIVE</span><span>{ALL.length} ROLLS IN</span></div>
              <div className={`mt-2 text-[2.2rem] leading-none ${h}`}>₹1,09,170</div>
              <div className="mt-3 flex h-1 gap-1">
                <span className="rounded-full bg-[#3b82f6]" style={{ width: "34%" }} />
                <span className="rounded-full bg-[#f97316]" style={{ width: "22%" }} />
                <span className="rounded-full bg-[#8b5cf6]" style={{ width: "18%" }} />
                <span className="rounded-full bg-[#10b981]" style={{ width: "14%" }} />
                <span className="rounded-full bg-[#eab308]" style={{ width: "12%" }} />
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-y-1 text-[11px] text-white/55">
                <span>● Cotton 34%</span><span>● Silk 22%</span><span>● Denim 18%</span><span>● Linen 14%</span>
              </div>
            </div>
            {[["10", "rolls read per bill"], ["3", "marketplaces, one stock"], ["CSV", "for Tally or Excel"]].map(([a, b]) => (
              <div key={b}><div className={`text-[2.2rem] leading-none ${h}`}>{a}</div><div className="mt-1.5 text-[13px] text-white/50">{b}</div></div>
            ))}
          </div>

          {/* 2. Bills in */}
          <div ref={reg(1)} className="story-scene top-[12%] max-w-[400px] sm:top-[17%]">
            <Tag n="01">The problem</Tag>
            <h2 className={`mt-5 text-[3.4rem] leading-none sm:text-[5.6rem] ${h}`}>Bills in.</h2>
            <p className="mt-6 text-[15px] leading-relaxed text-white/55 sm:mt-24 sm:text-base">Mill bills arrive as PDFs, Excel packing lists and handwritten chits. None of it is stock yet, so someone types it in.</p>
          </div>

          {/* 3. Reading */}
          <div ref={reg(2)} className="story-scene top-[7%] right-5 left-5 sm:top-[12%] sm:left-auto sm:right-12 sm:w-[46%]">
            <Tag n="02">Reading</Tag>
            <h2 className={`mt-5 text-[2.3rem] leading-[1.02] sm:text-[3.7rem] ${h}`}>
              Reads every roll,<br /><span className="text-white/40">not only the total.</span>
            </h2>
            <div className="story-card mt-7 hidden p-2 sm:block">
              <div className="flex items-center justify-between px-2 pb-2 pt-1">
                <div className="flex gap-1 font-mono text-[10px] tracking-[0.12em]">
                  <span className="rounded-md bg-white/10 px-2.5 py-1.5 text-white">JSON</span>
                  <span className="px-2.5 py-1.5 text-white/35">FIELDS</span>
                  <span className="px-2.5 py-1.5 text-white/35">RAW TEXT</span>
                </div>
                <span className="font-mono text-[10px] tracking-[0.12em] text-[#34d399]">MATCHED · {read} OF {ALL.length}</span>
              </div>
              <div className="rounded-lg bg-[#0a0c0d] px-4 py-3 font-mono text-[12.5px] leading-[1.7] text-white/80">
                <div className="text-white/30">{"// packing_list_"}{current.bill.slice(-4)}{".xls · 0.8s"}</div>
                <div>{"{"}</div>
                {[["mill", "Sample Weaving Mills", 0], ["roll", current.roll, 0], ["design", current.design, 0], ["lot", current.lot, 0], ["meters", current.meters.toFixed(2), 1], ["grade", current.grade, 1], ["rack", current.rack, 0]].map(([key, val, num]) => (
                  <div key={String(key)} className="pl-4"><span className="text-[#93c5fd]">&quot;{key}&quot;</span><span className="text-white/40">: </span><span className={num ? "text-[#fbbf24]" : "text-[#86efac]"}>{read ? (num ? val : `"${val}"`) : "…"}</span><span className="text-white/40">,</span></div>
                ))}
                <div className="pl-4"><span className="text-[#93c5fd]">&quot;bill_total_matches&quot;</span><span className="text-white/40">: </span><span className="text-[#fbbf24]">{billsDone ? "true" : "…"}</span></div>
                <div>{"}"}</div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Count k="Rolls" v={String(read)} />
              <Count k="Meters" v={metersRead.toLocaleString("en-IN")} />
              <Count k="Bills checked" v={`${billsDone} of ${BILLS.length}`} good={billsDone === BILLS.length} />
            </div>
          </div>

          {/* 4. Ledger */}
          <div ref={reg(3)} className="story-scene top-[7%] max-w-[440px] sm:top-[14%]">
            <Tag n="03">The ledger</Tag>
            <h2 className={`mt-5 text-[2.3rem] leading-[1.02] sm:text-[3.7rem] ${h}`}>
              Month end,<br /><span className="text-white/40">already done.</span>
            </h2>
            <p className="mt-5 hidden text-base leading-relaxed text-white/55 sm:block">Each entry lands with its type, GST rate and party, ready for profit and loss or a clean CSV for your accountant.</p>
          </div>
          <div ref={reg(3)} className="story-scene top-[33%] right-5 left-5 sm:top-[30%] sm:left-auto sm:right-12 sm:w-[min(570px,52%)]">
            <div className="story-card p-0">
              <div className="flex items-center justify-between px-5 py-4">
                <span className="text-[15px] font-medium text-white">December ledger</span>
                <div className="hidden gap-1 font-mono text-[10px] tracking-[0.12em] sm:flex">
                  <span className="px-2 py-1 text-white/35">ALL</span><span className="px-2 py-1 text-white/35">NEEDS REVIEW</span><span className="rounded-md bg-white/10 px-2 py-1 text-white">EXPORTED</span>
                </div>
              </div>
              <div className="border-t border-white/[0.06]">
                {LEDGER.map((l, j) => {
                  const on = clamp(rowsShown - j);
                  return (
                    <div key={l.who} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 border-b border-white/[0.05] px-5 py-3 sm:grid-cols-[auto_1fr_auto_auto_auto_auto]" style={{ opacity: 0.12 + on * 0.88, transform: `translateX(${(1 - on) * 12}px)` }}>
                      <span className="h-2 w-2 rounded-full" style={{ background: l.c }} />
                      <span className="min-w-0 truncate text-[13.5px] text-white/85">{l.who}</span>
                      <span className="hidden font-mono text-[10.5px] text-white/35 sm:block">{l.when.replace(", ", " · ")}</span>
                      <span className="hidden w-[78px] font-mono text-[10px] tracking-[0.1em] text-white/45 sm:block">{l.tag}</span>
                      <span className="hidden w-[66px] font-mono text-[10px] tracking-[0.1em] text-[#34d399] sm:block" style={{ opacity: on > 0.95 ? 1 : 0, transition: "opacity .3s ease-out" }}>POSTED ✓</span>
                      <span className={`text-right font-mono text-[13px] tabular-nums ${l.v < 0 ? "text-white/50" : "text-white"}`}>{l.v < 0 ? "−" : ""}{inr(l.v)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-end justify-between px-5 py-4">
                <span className="font-mono text-[10px] tracking-[0.12em] text-white/40">{LEDGER.length} ENTRIES · EXPORTED TO TALLY</span>
                <span className={`text-[1.8rem] leading-none tabular-nums ${h}`}>{inr((L_IN - L_OUT) * v.money)}</span>
              </div>
            </div>
          </div>

          {/* 5. Marketplaces */}
          <div ref={reg(4)} className="story-scene top-[8%] max-w-[440px] sm:top-[12%]">
            <Tag n="04">Integrations</Tag>
            <h2 className={`mt-5 text-[2.3rem] leading-[1.02] sm:text-[3.9rem] ${h}`}>
              Works with<br />the places<br /><span className="text-white/40">you already sell.</span>
            </h2>
            <p className="mt-5 hidden max-w-[340px] text-base leading-relaxed text-white/55 sm:block">Amazon, Flipkart and Meesho orders take meters off the same racks. GST invoices and a CSV for Tally go out on their own.</p>
          </div>

          {/* 6. Start */}
          <div ref={reg(5)} className="story-scene top-[12%] right-5 left-5 sm:top-[26%] sm:left-auto sm:right-12 sm:w-[50%] sm:text-right">
            <Tag n="05" right>Get started</Tag>
            <h2 className={`mt-5 text-[2.5rem] leading-[1.02] sm:text-[4.2rem] ${h}`}>
              Your first bill,<br /><span className="text-white/40">in five minutes.</span>
            </h2>
            <p className="mt-5 text-[15px] leading-relaxed text-white/55 sm:ml-auto sm:max-w-sm sm:text-base">Upload one packing list or type one bill. The demo already holds two months of sample stock.</p>
            <div className="pointer-events-auto mt-7 flex flex-wrap gap-3 sm:justify-end">
              <Link href="/login" className="story-btn story-btn-primary">Open the demo ↗</Link>
              <a href="#features" className="story-btn">See features</a>
            </div>
          </div>
        </div>

        {/* Scene ticks and progress */}
        <div className="story-ticks" aria-hidden>
          {Array.from({ length: N }, (_, n) => <span key={n} ref={(el) => { if (el) dots.current[n] = el; }} data-on={n === 0 ? "1" : "0"} />)}
        </div>
        <div ref={bar} className="absolute bottom-0 left-0 h-px w-full origin-left bg-[#34d399]" style={{ transform: "scaleX(0)" }} aria-hidden />
        <span className="sr-only">Sample data: {ALL.length} rolls, {TOTAL_M} m on two bills.</span>
      </div>
    </section>
  );
}

/** One printed bill on the paper, in the style of a till slip. */
function Slip({ mill, tag, c, when, bill, children, total, done }: { mill: string; tag: string; c: string; when: string; bill: string; children: React.ReactNode; total: string; done: boolean }) {
  return (
    <div className="pb-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-[12px] font-bold tracking-[0.02em] text-[#111]">{mill}</div>
          <div className="text-[8.5px] text-black/45">{when} · BILL {bill}</div>
        </div>
        <span className="paper-chip"><i style={{ background: c }} />{tag}</span>
      </div>
      <div className="mt-2 space-y-[3px] text-[10px] text-black/75">{children}</div>
      <div className="mt-2 flex justify-between border-t border-dashed border-black/25 pt-1.5 text-[11px] font-bold text-[#111]"><span>Total</span><span>{total}</span></div>
      <div className="paper-barcode mt-2" />
      <div className="mt-1.5 flex items-center gap-2 text-[8px] tracking-[0.14em] text-[#0f9f6e]" style={{ opacity: done ? 1 : 0.55 }}>
        <span>{done ? "MATCHED" : "READ"} 0.98</span><span className="h-px flex-1 bg-[#0f9f6e]/50" />
      </div>
    </div>
  );
}

/** Three identical copies of the printed strip, so it can loop without a seam. */
const Print = memo(function Print({ read }: { read: number }) {
  const packing = (n: number) => {
    const bill = BILLS[n];
    const done = bill.rolls.every((r) => (ORDER.get(r.roll) ?? 99) < read);
    return (
      <Slip key={bill.bill} mill="SAMPLE WEAVING MILLS" tag="PACKING" c="#10b981" when={n === 0 ? "16/12/26 11:15" : "16/12/26 11:16"} bill={bill.bill.slice(-4)}
        total={`${bill.rolls.reduce((s, r) => s + r.meters, 0).toFixed(2)} m`} done={done}>
        {bill.rolls.map((r) => (
          <div key={r.roll} className={`flex justify-between transition-colors duration-300 ${(ORDER.get(r.roll) ?? 99) < read ? "story-read" : ""}`}>
            <span>{r.roll} · {r.design}</span><span>{r.meters.toFixed(2)}</span>
          </div>
        ))}
      </Slip>
    );
  };
  const filler = (n: number) => {
    const f = FILLER[n];
    return (
      <Slip key={f.mill} mill={f.mill} tag={f.tag} c={f.c} when={f.when} bill={f.bill} total={f.total} done>
        {f.lines.map(([a, b]) => <div key={a} className="flex justify-between"><span>{a}</span><span>{b} m</span></div>)}
      </Slip>
    );
  };
  return (
    <>
      {[0, 1, 2].map((copy) => (
        <div key={copy} className="overflow-hidden px-6 pt-5" style={{ height: PRINT_H }}>
          {filler(0)}{packing(0)}{filler(1)}{filler(2)}{packing(1)}{filler(3)}{filler(4)}
        </div>
      ))}
    </>
  );
});

function Roller({ at, green, stripe }: { at: number; green?: boolean; stripe: (el: HTMLSpanElement | null) => void }) {
  return (
    <div className={`roller ${green ? "roller-green" : ""}`} style={{ top: `calc(${at * 100}% - 31px)` }}>
      <div className="roller-body"><span ref={stripe} className="roller-stripes" /></div>
      <span className="roller-face" />
      <span className="roller-end" />
    </div>
  );
}

function Tag({ n, right, children }: { n?: string; right?: boolean; children: React.ReactNode }) {
  return (
    <p className={`flex items-center gap-2.5 font-mono text-[11px] tracking-[0.14em] text-white/60 uppercase ${right ? "sm:justify-end" : ""}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-[#34d399] shadow-[0_0_0_3px_rgba(52,211,153,0.2)]" />
      {n ? `${n} / ` : ""}{children}
    </p>
  );
}

function Count({ k, v, good }: { k: string; v: string; good?: boolean }) {
  return (
    <div className={`flex items-center gap-2 rounded-lg border px-3 py-2 transition-colors duration-300 ${good ? "border-[#34d399]/30 bg-[#34d399]/10" : "border-white/[0.08] bg-white/[0.03]"}`}>
      <span className="font-mono text-[10px] tracking-[0.12em] text-white/40 uppercase">{k}</span>
      <span className={`font-mono text-[13px] font-bold tabular-nums ${good ? "text-[#34d399]" : "text-white"}`}>{v}</span>
    </div>
  );
}
