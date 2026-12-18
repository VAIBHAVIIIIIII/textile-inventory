"use client";
import { useMemo, useState } from "react";

type Article = { id: number; articleNo: string; name: string; rate: number; gstRate: number; material: string };
type Rack = { id: number; rackNo: string };
type Party = { id: number; name: string; state: string | null };
type Line = { key: number; articleId: number | ""; rackId: number | ""; meters: string; ratePerM: string; lotNo: string };

const inr = (n: number) => n.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });

export function LineItemsForm({ mode, articles, racks, parties, stock, shopState, defaultPartyId }: {
  mode: "sale" | "purchase";
  articles: Article[];
  racks: Rack[];
  parties: Party[];
  stock: Record<string, number>; // "articleId:rackId" → meters
  shopState: string;
  defaultPartyId?: number;
}) {
  const [partyId, setPartyId] = useState<number | "">(defaultPartyId ?? "");
  const [freight, setFreight] = useState("");
  const [lines, setLines] = useState<Line[]>([{ key: 1, articleId: "", rackId: "", meters: "", ratePerM: "", lotNo: "" }]);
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

  const update = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => {
      if (l.key !== key) return l;
      const next = { ...l, ...patch };
      if (patch.articleId !== undefined) {
        const a = patch.articleId ? byId.get(patch.articleId) : undefined;
        next.ratePerM = a ? String(a.rate) : "";
        const rs = racksFor(patch.articleId);
        next.rackId = rs[0]?.id ?? "";
      }
      return next;
    }));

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
    lines.filter((l) => l.articleId && l.rackId && l.meters).map(({ key: _k, ...l }) => l),
  );

  return (
    <div className="space-y-4">
      <input type="hidden" name="lines" value={payload} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="label">{mode === "sale" ? "Customer" : "Supplier"}</span>
          <select name="partyId" required className="input" value={partyId} onChange={(e) => setPartyId(e.target.value ? Number(e.target.value) : "")}>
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
              return (
                <tr key={l.key}>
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
                    <input className={`input ${over ? "border-rose-400" : ""}`} inputMode="decimal" placeholder="0.00" value={l.meters}
                      onChange={(e) => update(l.key, { meters: e.target.value })} />
                    {over && <span className="text-xs text-rose-600">Only {onRack} m here</span>}
                  </td>
                  <td>
                    <input className="input" inputMode="decimal" value={l.ratePerM} onChange={(e) => update(l.key, { ratePerM: e.target.value })} />
                  </td>
                  <td>
                    <input className="input" value={l.lotNo} onChange={(e) => update(l.key, { lotNo: e.target.value })} />
                  </td>
                  <td className="num pt-4">{inr(amt)}</td>
                  <td className="pt-3">
                    {lines.length > 1 && (
                      <button type="button" className="text-slate-400 hover:text-rose-600" aria-label="Remove line"
                        onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>✕</button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-sm"
        onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, articleId: "", rackId: "", meters: "", ratePerM: "", lotNo: "" }])}>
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
