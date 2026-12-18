"use client";
import { Fragment, useMemo, useState } from "react";

type Article = { id: number; articleNo: string; name: string; rate: number; gstRate: number; material: string };
type Rack = { id: number; rackNo: string };
type Party = { id: number; name: string; state: string | null };
type RollRow = { key: number; rollNo: string; meters: string; grade: string; netWtKg: string };
type Line = {
  key: number; articleId: number | ""; rackId: number | ""; meters: string; ratePerM: string; lotNo: string;
  grade: string; rolls: RollRow[]; showRolls: boolean;
};
const blankLine = (key: number): Line => ({ key, articleId: "", rackId: "", meters: "", ratePerM: "", lotNo: "", grade: "", rolls: [], showRolls: false });
const blankRoll = (key: number): RollRow => ({ key, rollNo: "", meters: "", grade: "", netWtKg: "" });
const rollMeters = (l: Line) => Math.round(l.rolls.reduce((s, r) => s + (parseFloat(r.meters) || 0), 0) * 100) / 100;
const hasRolls = (l: Line) => l.rolls.some((r) => r.rollNo.trim() || r.meters.trim());

const inr = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export function LineItemsForm({ mode, articles, racks, parties, stock, shopState, defaultPartyId, supplierRates = {} }: {
  mode: "sale" | "purchase";
  articles: Article[];
  racks: Rack[];
  parties: Party[];
  stock: Record<string, number>; // "articleId:rackId" → meters
  shopState: string;
  defaultPartyId?: number;
  supplierRates?: Record<string, number>; // "partyId|articleId|grade" → last rate that supplier charged
}) {
  const [partyId, setPartyId] = useState<number | "">(defaultPartyId ?? "");
  const [freight, setFreight] = useState("");
  const [lines, setLines] = useState<Line[]>([blankLine(1)]);
  const byId = useMemo(() => new Map(articles.map((a) => [a.id, a])), [articles]);
  const party = parties.find((p) => p.id === partyId);
  const interState = !!party?.state && party.state.toLowerCase() !== shopState.toLowerCase();

  const racksFor = (articleId: number | "") => {
    if (mode === "purchase" || !articleId) return racks.map((r) => ({ ...r, meters: articleId ? stock[`${articleId}:${r.id}`] ?? 0 : 0 }));
    return racks
      .map((r) => ({ ...r, meters: stock[`${articleId}:${r.id}`] ?? 0 }))
      .filter((r) => r.meters > 0)
      .sort((a, b) => b.meters - a.meters);
  };

  // Purchases start from what this supplier charged last time for the article (and grade), else the article's rate.
  const defaultRate = (pid: number | "", articleId: number | "", grade: string) => {
    if (!articleId) return "";
    const known = mode === "purchase" && pid
      ? supplierRates[`${pid}|${articleId}|${grade.trim()}`] ?? supplierRates[`${pid}|${articleId}|`]
      : undefined;
    const a = byId.get(articleId);
    return String(known ?? a?.rate ?? "");
  };

  const update = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => {
      if (l.key !== key) return l;
      const next = { ...l, ...patch };
      if (patch.articleId !== undefined) {
        next.ratePerM = defaultRate(partyId, patch.articleId, next.grade);
        const rs = racksFor(patch.articleId);
        next.rackId = rs[0]?.id ?? "";
      } else if (patch.grade !== undefined && next.articleId) {
        next.ratePerM = defaultRate(partyId, next.articleId, patch.grade);
      }
      if (patch.rolls !== undefined && hasRolls(next)) next.meters = String(rollMeters(next));
      return next;
    }));

  const updateRoll = (lineKey: number, rollKey: number, patch: Partial<RollRow>) => {
    const l = lines.find((x) => x.key === lineKey);
    if (l) update(lineKey, { rolls: l.rolls.map((r) => (r.key === rollKey ? { ...r, ...patch } : r)) });
  };
  const addRoll = (l: Line) => update(l.key, { showRolls: true, rolls: [...l.rolls, blankRoll(Math.max(0, ...l.rolls.map((r) => r.key)) + 1)] });

  function changeParty(pid: number | "") {
    setPartyId(pid);
    if (mode === "purchase") setLines((ls) => ls.map((l) => (l.articleId ? { ...l, ratePerM: defaultRate(pid, l.articleId, l.grade) } : l)));
  }

  const totals = lines.reduce(
    (acc, l) => {
      const a = l.articleId ? byId.get(l.articleId) : undefined;
      const amt = (parseFloat(l.meters) || 0) * (parseFloat(l.ratePerM) || 0);
      acc.sub += amt;
      acc.tax += a ? (amt * a.gstRate) / 100 : 0;
      acc.meters += parseFloat(l.meters) || 0;
      return acc;
    },
    { sub: 0, tax: 0, meters: 0 },
  );
  const freightN = mode === "purchase" ? parseFloat(freight) || 0 : 0;
  const maxRate = lines.reduce((m, l) => Math.max(m, l.articleId ? byId.get(l.articleId)?.gstRate ?? 0 : 0), 0);
  const freightTax = (freightN * maxRate) / 100;
  const grand = Math.round(totals.sub + totals.tax + freightN + freightTax);
  const payload = JSON.stringify(
    lines.filter((l) => l.articleId && l.rackId && l.meters).map((l) => ({
      articleId: l.articleId, rackId: l.rackId, meters: l.meters, ratePerM: l.ratePerM, lotNo: l.lotNo,
      ...(mode === "purchase" ? {
        grade: l.grade,
        rolls: l.rolls.filter((r) => r.rollNo.trim() || r.meters.trim())
          .map((r) => ({ rollNo: r.rollNo, meters: r.meters, grade: r.grade || l.grade, netWtKg: r.netWtKg })),
      } : {}),
    })),
  );

  return (
    <div className="space-y-4">
      <input type="hidden" name="lines" value={payload} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">{mode === "sale" ? "Customer" : "Supplier"}</span>
          <select name="partyId" required className="input" value={partyId} onChange={(e) => changeParty(e.target.value ? Number(e.target.value) : "")}>
            <option value="">Choose…</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>{p.name}{p.state ? ` · ${p.state}` : ""}</option>
            ))}
          </select>
          {party && (
            <span className="mt-1 block text-xs text-slate-500">
              {interState ? `Inter-state (${party.state}): IGST` : "Same state: CGST + SGST"}
            </span>
          )}
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="tbl min-w-[760px]">
          <thead>
            <tr>
              <th className="w-[32%]">Article</th>
              <th>Rack</th>
              <th className="w-28">Meters</th>
              <th className="w-28">Rate / m</th>
              <th className="w-24">Lot no.</th>
              {mode === "purchase" && <th className="w-20">Grade</th>}
              <th className="num w-28">Amount</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const rs = racksFor(l.articleId);
              const onRack = l.articleId && l.rackId ? stock[`${l.articleId}:${l.rackId}`] ?? 0 : 0;
              const over = mode === "sale" && !!l.meters && parseFloat(l.meters) > onRack;
              const amt = (parseFloat(l.meters) || 0) * (parseFloat(l.ratePerM) || 0);
              const fromRolls = mode === "purchase" && hasRolls(l);
              return (
                <Fragment key={l.key}>
                <tr>
                  <td>
                    <select className="input" value={l.articleId} onChange={(e) => update(l.key, { articleId: e.target.value ? Number(e.target.value) : "" })}>
                      <option value="">Choose article…</option>
                      {articles.map((a) => (
                        <option key={a.id} value={a.id}>{a.articleNo} · {a.name} ({a.material})</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <select className="input" value={l.rackId} onChange={(e) => update(l.key, { rackId: e.target.value ? Number(e.target.value) : "" })}>
                      <option value="">{mode === "sale" && l.articleId && !rs.length ? "No stock" : "Rack…"}</option>
                      {rs.map((r) => (
                        <option key={r.id} value={r.id}>{r.rackNo}{l.articleId ? ` · ${r.meters} m` : ""}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <input className={`input ${over ? "border-rose-400" : ""} ${fromRolls ? "bg-slate-50" : ""}`} inputMode="decimal" placeholder="0.00" value={l.meters}
                      readOnly={fromRolls} title={fromRolls ? "Total of the rolls below" : undefined}
                      onChange={(e) => update(l.key, { meters: e.target.value })} />
                    {over && <span className="text-xs text-rose-600">Only {onRack} m here</span>}
                    {mode === "purchase" && (
                      <button type="button" className="mt-1 block text-xs text-brand-700 hover:underline"
                        onClick={() => (l.rolls.length ? update(l.key, { showRolls: !l.showRolls }) : addRoll(l))}>
                        {l.rolls.length ? `${l.showRolls ? "Hide" : "Show"} rolls (${l.rolls.length})` : "+ Add rolls"}
                      </button>
                    )}
                  </td>
                  <td>
                    <input className="input" inputMode="decimal" value={l.ratePerM} onChange={(e) => update(l.key, { ratePerM: e.target.value })} />
                  </td>
                  <td>
                    <input className="input" value={l.lotNo} onChange={(e) => update(l.key, { lotNo: e.target.value })} />
                  </td>
                  {mode === "purchase" && (
                    <td>
                      <input className="input" value={l.grade} placeholder="Any" onChange={(e) => update(l.key, { grade: e.target.value })} />
                    </td>
                  )}
                  <td className="num pt-4">{inr(amt)}</td>
                  <td className="pt-3">
                    {lines.length > 1 && (
                      <button type="button" className="text-slate-400 hover:text-rose-600" aria-label="Remove line"
                        onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>✕</button>
                    )}
                  </td>
                </tr>
                {mode === "purchase" && l.showRolls && (
                  <tr className="bg-slate-50/60">
                    <td colSpan={8} className="!pt-0">
                      <div className="rounded-lg border border-dashed border-slate-300 bg-white p-3">
                        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
                          <span>Rolls on this line, as written on the bill. The line&apos;s meters become their total{l.lotNo ? `, all in lot ${l.lotNo}` : ""}.</span>
                          <span className="tabular-nums">{l.rolls.length} rolls · {rollMeters(l).toLocaleString("en-IN")} m</span>
                        </div>
                        <table className="w-full text-sm">
                          <thead className="text-left text-xs text-slate-500">
                            <tr><th className="pb-1 font-medium">Roll / than no.</th><th className="pb-1 font-medium">Meters</th><th className="pb-1 font-medium">Grade</th><th className="pb-1 font-medium">Net wt (kg)</th><th /></tr>
                          </thead>
                          <tbody>
                            {l.rolls.map((r) => (
                              <tr key={r.key}>
                                <td className="pr-2 pb-1"><input className="input py-1" value={r.rollNo} onChange={(e) => updateRoll(l.key, r.key, { rollNo: e.target.value })} /></td>
                                <td className="pr-2 pb-1"><input className="input py-1" inputMode="decimal" value={r.meters} onChange={(e) => updateRoll(l.key, r.key, { meters: e.target.value })}
                                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addRoll(l); } }} /></td>
                                <td className="pr-2 pb-1"><input className="input py-1" placeholder={l.grade || "Same as line"} value={r.grade} onChange={(e) => updateRoll(l.key, r.key, { grade: e.target.value })} /></td>
                                <td className="pr-2 pb-1"><input className="input py-1" inputMode="decimal" value={r.netWtKg} onChange={(e) => updateRoll(l.key, r.key, { netWtKg: e.target.value })} /></td>
                                <td className="pb-1">
                                  <button type="button" className="text-slate-400 hover:text-rose-600" aria-label="Remove roll"
                                    onClick={() => update(l.key, { rolls: l.rolls.filter((x) => x.key !== r.key) })}>✕</button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <button type="button" className="btn btn-sm mt-2" onClick={() => addRoll(l)}>+ Add roll</button>
                        <span className="ml-2 text-xs text-slate-400">Press Enter in Meters to add the next roll.</span>
                      </div>
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-sm"
        onClick={() => setLines((ls) => [...ls, blankLine(Math.max(...ls.map((x) => x.key)) + 1)])}>
        + Add line
      </button>

      <div className="ml-auto w-full max-w-xs space-y-1 rounded-lg bg-slate-50 p-4 text-sm">
        <Row k="Total meters" v={`${totals.meters.toLocaleString("en-IN")} m`} />
        {mode === "purchase" && (
          <label className="flex items-center justify-between gap-2 text-slate-600">
            <span>Freight / insurance</span>
            <input name="freight" className="input w-28 py-1 text-right" inputMode="decimal" placeholder="0" value={freight} onChange={(e) => setFreight(e.target.value)} />
          </label>
        )}
        <Row k="Taxable value" v={inr(totals.sub + freightN)} />
        {interState ? <Row k="IGST" v={inr(totals.tax + freightTax)} /> : (<><Row k="CGST" v={inr((totals.tax + freightTax) / 2)} /><Row k="SGST" v={inr((totals.tax + freightTax) / 2)} /></>)}
        <div className="border-t border-slate-200 pt-1"><Row k="Total (rounded)" v={inr(grand)} bold /></div>
      </div>
    </div>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "font-semibold text-slate-900" : "text-slate-600"}`}>
      <span>{k}</span><span className="tabular-nums">{v}</span>
    </div>
  );
}
