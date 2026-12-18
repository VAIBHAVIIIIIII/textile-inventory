"use client";
import { useEffect, useMemo, useRef, useState } from "react";

/**
 * A scroll-driven 3D strip of cloth with a mill's packing list printed on it. The cloth
 * comes off a roll at the front, runs back past a reader bar, and each roll line that
 * crosses the bar is "parsed" into stock on the right. Sample data only (invented mill).
 */

type Line =
  | { kind: "head"; text: string; sub?: string }
  | { kind: "cols" }
  | { kind: "roll"; roll: string; design: string; lot: string; meters: number; grade: string; wt: number; rack: string; rate: number }
  | { kind: "total"; text: string; meters: number; rolls: number; bill: string };

const LINES: Line[] = [
  { kind: "head", text: "SAMPLE WEAVING MILLS", sub: "Delivery note · Bill SWM26-27-0411 · 10 Dec 2026" },
  { kind: "cols" },
  { kind: "roll", roll: "SWR100101", design: "SW2201-01", lot: "LT26/0101", meters: 62, grade: "1", wt: 13.1, rack: "R-06", rate: 148 },
  { kind: "roll", roll: "SWR100102", design: "SW2201-01", lot: "LT26/0101", meters: 58, grade: "1", wt: 12.3, rack: "R-06", rate: 148 },
  { kind: "roll", roll: "SWR100103", design: "SW2201-02", lot: "LT26/0102", meters: 75, grade: "1", wt: 15.9, rack: "R-06", rate: 148 },
  { kind: "roll", roll: "SWR100104", design: "SW3105-01", lot: "LT26/0140", meters: 110, grade: "1", wt: 22.4, rack: "R-06", rate: 168 },
  { kind: "roll", roll: "SWR100105", design: "SW3105-01", lot: "LT26/0140", meters: 96, grade: "1", wt: 19.6, rack: "R-06", rate: 168 },
  { kind: "roll", roll: "SWR100106", design: "SW3105-01", lot: "LT26/0140", meters: 41, grade: "2", wt: 8.4, rack: "R-06", rate: 140 },
  { kind: "total", text: "6 rolls", meters: 442, rolls: 6, bill: "SWM26-27-0411" },
  { kind: "head", text: "SAMPLE WEAVING MILLS", sub: "Delivery note · Bill SWM26-27-0412 · 10 Dec 2026" },
  { kind: "cols" },
  { kind: "roll", roll: "SWR100201", design: "SW2201-01", lot: "LT26/0101", meters: 18, grade: "3", wt: 3.8, rack: "R-07", rate: 110 },
  { kind: "roll", roll: "SWR100202", design: "SW2201-01", lot: "LT26/0101", meters: 22, grade: "3", wt: 4.7, rack: "R-07", rate: 110 },
  { kind: "roll", roll: "SWR100203", design: "SW3105-01", lot: "LT26/0141", meters: 33, grade: "3", wt: 6.7, rack: "R-07", rate: 110 },
  { kind: "roll", roll: "SWR100204", design: "SW3105-01", lot: "LT26/0141", meters: 27, grade: "3", wt: 5.5, rack: "R-07", rate: 110 },
  { kind: "total", text: "4 rolls", meters: 100, rolls: 4, bill: "SWM26-27-0412" },
];

const STEPS = [
  { at: 0, title: "The mill sends cloth with a packing list", body: "Two bills, ten rolls, every roll with its lot, grade and meters." },
  { at: 0.12, title: "Each roll line is read as it passes", body: "Design, lot, roll no., meters, grade and weight go straight into stock." },
  { at: 0.5, title: "Totals are checked against the mill's", body: "Bill SWM26-27-0411: 6 rolls, 442 m. It matches, so nothing is guessed." },
  { at: 0.88, title: "Rolls are on racks and the bill is made", body: "Stock by rack, the purchase bill with GST, and each supplier's rate by grade." },
];

const inr = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n));

export function FabricTape() {
  const section = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLDivElement>(null);
  const cloth = useRef<HTMLDivElement>(null);
  const roll = useRef<HTMLDivElement>(null);
  const rowEls = useRef<(HTMLDivElement | null)[]>([]);
  const [progress, setProgress] = useState(0);
  const [read, setRead] = useState(0); // how many lines have crossed the reader bar
  const geo = useRef({ planeH: 0, clothH: 0, tops: [] as number[] });

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const measure = () => {
      geo.current = {
        planeH: plane.current?.clientHeight ?? 0,
        clothH: cloth.current?.scrollHeight ?? 0,
        tops: rowEls.current.map((el) => (el ? el.offsetTop + el.offsetHeight / 2 : 0)),
      };
    };
    let raf = 0;
    const tick = () => {
      raf = 0;
      const el = section.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const span = el.offsetHeight - window.innerHeight;
      const p = reduce ? 1 : clamp(-r.top / Math.max(1, span));
      const { planeH, clothH, tops } = geo.current;
      const scanY = planeH * 0.42; // reader bar, from the top of the plane
      // The cloth starts just above the roll and travels back until its last line is well past the reader.
      const travel = clothH + planeH - scanY;
      const off = p * travel;
      cloth.current?.style.setProperty("transform", `translate3d(0, ${planeH - off}px, 0)`);
      // The roll gives up cloth as it turns: smaller and spun.
      if (roll.current) {
        roll.current.style.setProperty("--d", `${Math.round(118 - 58 * p)}px`);
        roll.current.style.setProperty("--spin", `${off * 0.9}px`);
      }
      let n = 0;
      for (const t of tops) if (planeH + t - off <= scanY) n += 1;
      setRead(n);
      setProgress(p);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(tick); };
    const onResize = () => { measure(); onScroll(); };
    measure(); tick();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onResize); cancelAnimationFrame(raf); };
  }, []);

  const parsed = useMemo(() => LINES.slice(0, read), [read]);
  const rolls = parsed.filter((l): l is Extract<Line, { kind: "roll" }> => l.kind === "roll");
  const totals = parsed.filter((l): l is Extract<Line, { kind: "total" }> => l.kind === "total");
  const meters = rolls.reduce((s, r) => s + r.meters, 0);
  const value = rolls.reduce((s, r) => s + r.meters * r.rate, 0);
  const step = [...STEPS].reverse().find((s) => progress >= s.at) ?? STEPS[0];
  const racks = ["R-06", "R-07"].map((rack) => ({ rack, rolls: rolls.filter((r) => r.rack === rack) }));

  return (
    <section ref={section} className="relative" style={{ height: "520vh" }} aria-label="How a mill packing list becomes stock">
      <div className="sticky top-0 flex h-screen items-center overflow-hidden">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-6 px-4 lg:grid-cols-[1.1fr_1fr] lg:gap-10">
          {/* Stage */}
          <div className="relative mx-auto h-[44vh] w-full max-w-[460px] sm:h-[58vh] lg:h-[86vh]" style={{ perspective: "1100px", perspectiveOrigin: "50% 8%" }}>
            <div ref={plane} className="tape-plane absolute inset-x-0 bottom-[54px] mx-auto h-[150%] w-[86%] overflow-hidden"
              style={{ transform: "rotateX(54deg)", transformOrigin: "50% 100%" }}>
              <div ref={cloth} className="fabric absolute inset-x-0 top-0 will-change-transform">
                <div className="selvedge left-0" aria-hidden />
                <div className="selvedge right-0" aria-hidden />
                <div className="px-8 pb-10 pt-6">
                  {LINES.map((l, i) => (
                    <div key={i} ref={(el) => { rowEls.current[i] = el; }} className={`print-row ${i < read ? "is-read" : ""}`}>
                      {l.kind === "head" && (
                        <div className="pt-8 text-center">
                          <div className="text-[15px] font-bold tracking-[0.25em]">{l.text}</div>
                          <div className="mt-1 text-[10px] tracking-wider opacity-80">{l.sub}</div>
                        </div>
                      )}
                      {l.kind === "cols" && (
                        <div className="mt-3 grid grid-cols-[1.25fr_1fr_0.7fr_0.5fr] border-y border-dashed border-current/50 py-1 text-[9px] uppercase tracking-wider opacity-80">
                          <span>Roll</span><span>Design · lot</span><span className="text-right">Meters</span><span className="text-right">Gr.</span>
                        </div>
                      )}
                      {l.kind === "roll" && (
                        <div className="grid grid-cols-[1.25fr_1fr_0.7fr_0.5fr] py-[7px] text-[11px]">
                          <span>{l.roll}</span>
                          <span className="leading-tight">{l.design}<br /><span className="text-[9px] opacity-75">{l.lot}</span></span>
                          <span className="text-right">{l.meters.toFixed(2)}</span>
                          <span className="text-right">{l.grade}</span>
                        </div>
                      )}
                      {l.kind === "total" && (
                        <div className="mt-1 flex justify-between border-t-2 border-double border-current/70 pt-1 text-[11px] font-bold">
                          <span>TOTAL · {l.text}</span><span>{l.meters.toFixed(2)} m</span>
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="pt-10 text-center text-[9px] tracking-[0.3em] opacity-60">· · · END OF LIST · · ·</div>
                </div>
              </div>
              {/* Reader bar */}
              <div className="reader" style={{ top: "42%" }} aria-hidden><span>reading</span></div>
            </div>
            {/* Roll at the front */}
            <div ref={roll} className="roll absolute inset-x-0 bottom-0 mx-auto w-[92%]" aria-hidden />
          </div>

          {/* What the app makes of it */}
          <div className="relative space-y-4 text-slate-200">
            <div className="min-h-[92px]">
              <div className="text-xs font-medium uppercase tracking-[0.2em] text-emerald-300/80">Packing list import</div>
              <h2 key={step.title} className="step-in mt-2 text-2xl font-semibold text-white sm:text-3xl">{step.title}</h2>
              <p key={step.body} className="step-in mt-2 max-w-md text-sm text-slate-400">{step.body}</p>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Stat k="Rolls" v={String(rolls.length)} />
              <Stat k="Meters" v={meters.toLocaleString("en-IN")} />
              <Stat k="Goods value" v={inr(value)} />
            </div>
            <div className="hidden space-y-1.5 sm:block">
              {rolls.slice(-4).map((r) => (
                <div key={r.roll} className="parsed-row flex items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs">
                  <span className="font-mono text-slate-300">{r.roll}</span>
                  <span className="text-slate-400">{r.design} · grade {r.grade}</span>
                  <span className="tabular-nums text-white">{r.meters} m</span>
                  <span className="rounded bg-emerald-400/15 px-1.5 py-0.5 text-emerald-300">{r.rack}</span>
                </div>
              ))}
              {totals.map((t) => (
                <div key={t.bill} className="parsed-row rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
                  ✓ Bill {t.bill}: {t.rolls} rolls, {t.meters} m, matches the mill&apos;s total
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {racks.map((r) => (
                <div key={r.rack} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span>Rack {r.rack}</span><span className="tabular-nums">{r.rolls.reduce((s, x) => s + x.meters, 0)} m</span>
                  </div>
                  <div className="mt-2 flex h-14 flex-wrap content-end gap-1">
                    {r.rolls.map((x) => (
                      <span key={x.roll} title={`${x.roll}, ${x.meters} m`} className="rack-roll"
                        style={{ width: `${Math.max(14, Math.min(46, x.meters / 2.4))}px`, background: x.design.startsWith("SW31") ? "#3b4a86" : x.design.endsWith("02") ? "#7a5c3e" : "#c9b48a" }} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="pointer-events-none absolute bottom-0 left-0 h-1 bg-emerald-400/70" style={{ width: `${progress * 100}%` }} />
      </div>
    </section>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{k}</div>
      <div className="mt-1 text-lg font-semibold tabular-nums text-white">{v}</div>
    </div>
  );
}
