"use client";
import Link from "next/link";
import { useMemo, useState } from "react";

type Opt = { id: number; name: string };
type Rack = { id: number; rackNo: string };
type Roll = {
  designRef: string; lotNo: string | null; rollNo: string; meters: number; grade: string | null;
  netWtKg: number | null; grossWtKg: number | null; pieces: string | null;
};
type DocDesign = { designRef: string; meters: number; rolls: number; lots: string[]; grades: string[] };
type Doc = {
  supplierName: string | null; supplierGstin: string | null; invoiceNo: string; date: string | null; orderNo: string | null;
  rolls: Roll[]; totalMeters: number; statedMeters: number | null; warnings: string[]; alreadyEntered: boolean; designs: DocDesign[];
};
type GradeStat = { grade: string; rolls: number; meters: number };
type Design = {
  designRef: string; meters: number; rolls: number; articleId: number | null; articleLabel: string | null; purchaseRate: number | null;
  grades: GradeStat[]; knownRates: Record<string, number>;
};
type Preview = {
  fileName: string; docs: Doc[]; designs: Design[]; warnings: string[];
  supplier: { partyId: number; name: string } | null;
  supplierGuess: { name: string; gstin: string | null; state: string | null };
};
type Choice = {
  articleId: number | "new"; name: string; materialTypeId: number | ""; saleRate: string; blend: string;
  rate: string; byGrade: boolean; gradeRates: Record<string, string>;
};
type Result = { invoiceNo: string; status: "created" | "skipped" | "error"; message: string; invoiceId?: number };

const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const gradeName = (g: string) => (g ? `Grade ${g}` : "No grade");

/** Rates to start from: what this supplier charged last time (per grade if it priced grades apart), else the article's rate. */
function startingRates(d: Design, supplierId: number | "new"): Pick<Choice, "rate" | "byGrade" | "gradeRates"> {
  const known = (g: string) => (supplierId === "new" ? undefined : d.knownRates[`${supplierId}|${g}`]);
  const base = known("") ?? d.purchaseRate ?? null;
  const graded = d.grades.filter((g) => g.grade && known(g.grade) !== undefined);
  const gradeRates = Object.fromEntries(d.grades.map((g) => [g.grade, String(known(g.grade) ?? base ?? "")]));
  return { rate: base ? String(base) : "", byGrade: graded.length > 0 && d.grades.length > 1, gradeRates };
}

/** The bill's rolls of one design, split by grade. */
function gradesOn(doc: Doc, ref: string): GradeStat[] {
  const m = new Map<string, GradeStat>();
  for (const r of doc.rolls) {
    if (r.designRef !== ref) continue;
    const g = r.grade ?? "";
    const e = m.get(g) ?? { grade: g, rolls: 0, meters: 0 };
    e.rolls += 1; e.meters = Math.round((e.meters + r.meters) * 100) / 100;
    m.set(g, e);
  }
  return [...m.values()].sort((a, b) => a.grade.localeCompare(b.grade));
}

export function PackingListImport({ racks, materialTypes, suppliers, articles }: {
  racks: Rack[]; materialTypes: Opt[]; suppliers: Opt[]; articles: { id: number; label: string }[];
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<Result[] | null>(null);
  const [supplierId, setSupplierId] = useState<number | "new">("new");
  const [newSupplier, setNewSupplier] = useState({ name: "", gstin: "", state: "" });
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [defaultRack, setDefaultRack] = useState<number | "">(racks[0]?.id ?? "");
  const [overrides, setOverrides] = useState<Record<string, { rate?: string; rackId?: number }>>({});
  const [include, setInclude] = useState<Record<string, boolean>>({});

  async function readFile() {
    if (!file) { setError("Choose the packing list file first"); return; }
    setBusy(true); setError(""); setResults(null);
    const fd = new FormData();
    fd.set("file", file);
    try {
      const res = await fetch("/api/packing-list", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Couldn't read the file");
      const p = body as Preview;
      setPreview(p);
      const sid = p.supplier?.partyId ?? "new";
      setSupplierId(sid);
      setNewSupplier({ name: p.supplierGuess.name, gstin: p.supplierGuess.gstin ?? "", state: p.supplierGuess.state ?? "" });
      setChoices(Object.fromEntries(p.designs.map((d) => [d.designRef, {
        articleId: d.articleId ?? "new", name: d.designRef, materialTypeId: materialTypes[0]?.id ?? "",
        saleRate: "", blend: "", ...startingRates(d, sid),
      }])));
      setInclude(Object.fromEntries(p.docs.map((d) => [d.invoiceNo, !d.alreadyEntered])));
      setOverrides({});
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const setChoice = (ref: string, patch: Partial<Choice>) => setChoices((c) => ({ ...c, [ref]: { ...c[ref], ...patch } }));
  function changeSupplier(id: number | "new") {
    setSupplierId(id);
    // Each supplier charges its own rates, so start again from what this one charged last time.
    if (preview) setChoices((c) => Object.fromEntries(preview.designs.map((d) => [d.designRef, { ...c[d.designRef], ...startingRates(d, id) }])));
  }
  const key = (inv: string, ref: string) => `${inv}|${ref}`;
  // When a design is priced by grade, each grade gets its own rate (and its own row on the bill).
  const rowGrade = (ref: string, grade: string | null) => (choices[ref]?.byGrade ? grade ?? "" : null);
  const rateKey = (inv: string, ref: string, grade: string | null) => `${inv}|${ref}|${rowGrade(ref, grade) ?? "*"}`;
  const baseRate = (ref: string, grade: string | null) => {
    const c = choices[ref];
    if (!c) return "";
    return c.byGrade ? c.gradeRates[grade ?? ""] ?? c.rate : c.rate;
  };
  const rateFor = (inv: string, ref: string, grade: string | null) => overrides[rateKey(inv, ref, grade)]?.rate ?? baseRate(ref, grade);
  const rackFor = (inv: string, ref: string) => overrides[key(inv, ref)]?.rackId ?? defaultRack;
  const rowsOf = (d: Doc) => d.designs.flatMap((g) =>
    choices[g.designRef]?.byGrade ? gradesOn(d, g.designRef).map((s) => ({ ...s, designRef: g.designRef, priced: s.grade as string | null })) : [{ designRef: g.designRef, grade: g.grades.join(", "), rolls: g.rolls, meters: g.meters, priced: null as string | null }]);

  const chosen = useMemo(() => (preview ? preview.docs.filter((d) => include[d.invoiceNo]) : []), [preview, include]);
  const totals = useMemo(() => {
    let meters = 0, rolls = 0, value = 0;
    for (const d of chosen) for (const r of d.rolls) {
      meters += r.meters; rolls += 1; value += r.meters * (parseFloat(rateFor(d.invoiceNo, r.designRef, r.grade)) || 0);
    }
    return { meters, rolls, value };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, choices, overrides]);

  const problems = useMemo(() => {
    const out: string[] = [];
    if (!preview) return out;
    if (!chosen.length) out.push("Tick at least one bill to enter");
    if (supplierId === "new" && !newSupplier.name.trim()) out.push("Enter the supplier's name");
    const refs = new Set(chosen.flatMap((d) => d.designs.map((g) => g.designRef)));
    for (const ref of refs) {
      const c = choices[ref];
      if (c?.articleId === "new" && (!c.name.trim() || !c.materialTypeId)) out.push(`Name and material for new article ${ref}`);
    }
    for (const d of chosen) for (const g of rowsOf(d)) {
      const what = g.priced !== null ? `${g.designRef} ${gradeName(g.priced).toLowerCase()}` : g.designRef;
      if (!(parseFloat(rateFor(d.invoiceNo, g.designRef, g.priced)) > 0)) out.push(`Rate for ${what} on bill ${d.invoiceNo}`);
      if (!rackFor(d.invoiceNo, g.designRef)) out.push(`Rack for ${g.designRef} on bill ${d.invoiceNo}`);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview, chosen, choices, overrides, supplierId, newSupplier, defaultRack]);

  async function save() {
    if (!preview || problems.length) return;
    setBusy(true); setError("");
    const body = {
      fileName: preview.fileName,
      supplier: supplierId === "new"
        ? { create: { name: newSupplier.name.trim(), gstin: newSupplier.gstin.trim() || null, state: newSupplier.state.trim() || null } }
        : { partyId: supplierId },
      designs: preview.designs.map((d) => {
        const c = choices[d.designRef];
        return {
          designRef: d.designRef,
          articleId: c.articleId === "new" ? null : c.articleId,
          create: c.articleId === "new"
            ? { name: c.name.trim(), materialTypeId: Number(c.materialTypeId), saleRatePerM: parseFloat(c.saleRate) || parseFloat(c.rate) || 0, blend: c.blend.trim() || null }
            : null,
        };
      }),
      docs: preview.docs.map((d) => ({
        invoiceNo: d.invoiceNo, date: d.date, orderNo: d.orderNo, include: !!include[d.invoiceNo], rolls: d.rolls,
        rows: rowsOf(d).map((g) => ({
          designRef: g.designRef, grade: g.priced, ratePerM: parseFloat(rateFor(d.invoiceNo, g.designRef, g.priced)) || 0,
          rackId: Number(rackFor(d.invoiceNo, g.designRef)),
        })),
      })),
    };
    try {
      const res = await fetch("/api/packing-list", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || "Couldn't save");
      setResults(out.results);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (results) {
    const created = results.filter((r) => r.status === "created");
    return (
      <div className="card card-pad space-y-4">
        <h2 className="text-lg font-semibold">{created.length} of {results.length} bills entered</h2>
        <table className="tbl">
          <thead><tr><th>Bill</th><th>Result</th><th /></tr></thead>
          <tbody>
            {results.map((r) => (
              <tr key={r.invoiceNo}>
                <td className="font-medium">{r.invoiceNo}</td>
                <td className={r.status === "error" ? "text-rose-700" : r.status === "skipped" ? "text-slate-500" : "text-emerald-700"}>
                  {r.status === "created" ? `Entered, ${r.message}` : r.message}
                </td>
                <td>{r.invoiceId && <Link className="link" href={`/invoices/${r.invoiceId}`}>Open bill</Link>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex gap-2">
          <Link href="/rolls" className="btn btn-primary">See rolls</Link>
          <button className="btn" onClick={() => { setResults(null); setPreview(null); setFile(null); }}>Upload another list</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="card card-pad space-y-3">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <label className="block">
            <span className="label">Packing list from the mill (.xls, .xlsx, .csv or .txt)</span>
            <input type="file" accept=".xls,.xlsx,.csv,.txt,.tsv" className="input file:mr-3 file:rounded file:border-0 file:bg-brand-50 file:px-2 file:py-1 file:text-brand-700"
              onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); setError(""); }} />
          </label>
          <button className="btn btn-primary" onClick={readFile} disabled={busy || !file}>{busy && !preview ? "Reading…" : "Read the list"}</button>
        </div>
        <p className="text-xs text-slate-500">
          The list needs a bill no. and a roll table with design, roll no. and meters (lot, grade and weights are kept too).{" "}
          <a className="link" href="/api/samples/mill-packing-list.csv">Download a sample list</a> to try it.
        </p>
        {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error}</div>}
      </div>

      {preview && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <Tile k="Bills in file" v={String(preview.docs.length)} />
            <Tile k="Bills to enter" v={String(chosen.length)} />
            <Tile k="Rolls" v={String(totals.rolls)} />
            <Tile k="Meters" v={fmt(totals.meters)} />
          </div>

          <div className="card card-pad space-y-3">
            <h2 className="font-semibold">Supplier</h2>
            <div className="grid gap-4 sm:grid-cols-4">
              <label className="block sm:col-span-1">
                <span className="label">Supplier</span>
                <select className="input" value={supplierId} onChange={(e) => changeSupplier(e.target.value === "new" ? "new" : Number(e.target.value))}>
                  <option value="new">Add as a new supplier</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </label>
              {supplierId === "new" && (
                <>
                  <label className="block"><span className="label">Name</span><input className="input" value={newSupplier.name} onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })} /></label>
                  <label className="block"><span className="label">GSTIN</span><input className="input" value={newSupplier.gstin} onChange={(e) => setNewSupplier({ ...newSupplier, gstin: e.target.value.toUpperCase() })} /></label>
                  <label className="block"><span className="label">State</span><input className="input" value={newSupplier.state} onChange={(e) => setNewSupplier({ ...newSupplier, state: e.target.value })} /></label>
                </>
              )}
            </div>
            {preview.supplier && <p className="text-xs text-slate-500">Matched to {preview.supplier.name} by GSTIN or name.</p>}
            {supplierId !== "new" && <p className="text-xs text-slate-500">Rates start from what this supplier charged on its last bill, per grade where it priced grades apart.</p>}
          </div>

          <div className="card overflow-x-auto">
            <div className="card-pad pb-2">
              <h2 className="font-semibold">Designs</h2>
              <p className="text-xs text-slate-500">Each mill design ref becomes an article. The rate here fills every bill. Tick "Rate by grade" when the supplier charges each grade differently, and you can still change any rate on a bill below.</p>
            </div>
            <table className="tbl">
              <thead><tr><th>Design ref</th><th className="num">Rolls</th><th className="num">Meters</th><th>Article</th><th>New article details</th><th className="num">Purchase rate / m*</th></tr></thead>
              <tbody>
                {preview.designs.map((d) => {
                  const c = choices[d.designRef];
                  if (!c) return null;
                  return (
                    <tr key={d.designRef}>
                      <td className="font-medium">{d.designRef}</td>
                      <td className="num">{d.rolls}</td>
                      <td className="num">{fmt(d.meters)}</td>
                      <td>
                        <select className="input min-w-48" value={c.articleId} onChange={(e) => setChoice(d.designRef, { articleId: e.target.value === "new" ? "new" : Number(e.target.value) })}>
                          <option value="new">Add as a new article</option>
                          {articles.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                        </select>
                      </td>
                      <td>
                        {c.articleId === "new" ? (
                          <div className="flex min-w-96 gap-2">
                            <input className="input" placeholder="Name" value={c.name} onChange={(e) => setChoice(d.designRef, { name: e.target.value })} />
                            <select className="input" value={c.materialTypeId} onChange={(e) => setChoice(d.designRef, { materialTypeId: Number(e.target.value) })}>
                              {materialTypes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                            </select>
                            <input className="input w-28" inputMode="decimal" placeholder="Sale ₹/m" value={c.saleRate} onChange={(e) => setChoice(d.designRef, { saleRate: e.target.value })} />
                          </div>
                        ) : <span className="text-xs text-slate-500">Already in your articles</span>}
                      </td>
                      <td className="num">
                        {c.byGrade ? (
                          <div className="ml-auto grid w-max gap-1">
                            {d.grades.map((g) => (
                              <label key={g.grade} className="flex items-center justify-end gap-2 text-xs text-slate-500">
                                <span>{gradeName(g.grade)} · {g.rolls} rolls</span>
                                <input className="input w-24 py-1 text-right" inputMode="decimal" placeholder="₹" value={c.gradeRates[g.grade] ?? ""}
                                  onChange={(e) => setChoice(d.designRef, { gradeRates: { ...c.gradeRates, [g.grade]: e.target.value } })} />
                              </label>
                            ))}
                          </div>
                        ) : (
                          <input className="input w-28 text-right" inputMode="decimal" placeholder="₹" value={c.rate} onChange={(e) => setChoice(d.designRef, { rate: e.target.value })} />
                        )}
                        {d.grades.length > 1 && (
                          <label className="mt-1 flex items-center justify-end gap-1 text-xs text-slate-600">
                            <input type="checkbox" checked={c.byGrade} onChange={(e) => setChoice(d.designRef, {
                              byGrade: e.target.checked,
                              gradeRates: e.target.checked ? Object.fromEntries(d.grades.map((g) => [g.grade, c.gradeRates[g.grade] || c.rate])) : c.gradeRates,
                            })} />
                            Rate by grade
                          </label>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="card card-pad flex flex-wrap items-end gap-4">
            <label className="block">
              <span className="label">Put rolls on rack</span>
              <select className="input" value={defaultRack} onChange={(e) => setDefaultRack(Number(e.target.value))}>
                {racks.map((r) => <option key={r.id} value={r.id}>{r.rackNo}</option>)}
              </select>
            </label>
            <p className="pb-2 text-xs text-slate-500">You can pick a different rack for a design on any bill below.</p>
          </div>

          {preview.docs.map((d) => (
            <div key={d.invoiceNo} className={`card overflow-x-auto ${include[d.invoiceNo] ? "" : "opacity-60"}`}>
              <div className="card-pad flex flex-wrap items-center justify-between gap-2 pb-2">
                <label className="flex items-center gap-2 font-semibold">
                  <input type="checkbox" checked={!!include[d.invoiceNo]} disabled={d.alreadyEntered}
                    onChange={(e) => setInclude({ ...include, [d.invoiceNo]: e.target.checked })} />
                  Bill {d.invoiceNo}
                </label>
                <div className="text-sm text-slate-500">
                  {d.date ?? "No date"}{d.orderNo ? ` · order ${d.orderNo}` : ""} · {d.rolls.length} rolls · {fmt(d.totalMeters)} m
                  {d.alreadyEntered && <span className="ml-2 badge bg-slate-100 text-slate-600">Already entered</span>}
                </div>
              </div>
              {d.warnings.map((w) => <div key={w} className="mx-4 mb-2 rounded bg-amber-50 px-3 py-1 text-xs text-amber-800">{w}</div>)}
              <table className="tbl">
                <thead><tr><th>Design</th><th>Lots</th><th>Grade</th><th className="num">Rolls</th><th className="num">Meters</th><th className="num">Rate / m</th><th>Rack</th></tr></thead>
                <tbody>
                  {rowsOf(d).map((g) => {
                    const rk = rateKey(d.invoiceNo, g.designRef, g.priced);
                    const lots = d.designs.find((x) => x.designRef === g.designRef)?.lots ?? [];
                    return (
                    <tr key={rk}>
                      <td className="font-medium">{g.designRef}</td>
                      <td className="text-xs">{lots.join(", ")}</td>
                      <td className="text-xs">{g.priced !== null ? gradeName(g.priced) : g.grade}</td>
                      <td className="num">{g.rolls}</td>
                      <td className="num">{fmt(g.meters)}</td>
                      <td className="num">
                        <input className="input w-24 text-right" inputMode="decimal" placeholder={baseRate(g.designRef, g.priced) || "₹"}
                          value={overrides[rk]?.rate ?? ""}
                          onChange={(e) => setOverrides({ ...overrides, [rk]: { ...overrides[rk], rate: e.target.value || undefined } })} />
                      </td>
                      <td>
                        <select className="input" value={rackFor(d.invoiceNo, g.designRef)}
                          onChange={(e) => setOverrides({ ...overrides, [key(d.invoiceNo, g.designRef)]: { ...overrides[key(d.invoiceNo, g.designRef)], rackId: Number(e.target.value) } })}>
                          {racks.map((r) => <option key={r.id} value={r.id}>{r.rackNo}</option>)}
                        </select>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}

          <div className="card card-pad space-y-3">
            <div className="text-sm text-slate-600">
              {chosen.length} bills, {totals.rolls} rolls, {fmt(totals.meters)} m. Goods value before GST about ₹{fmt(Math.round(totals.value))}.
            </div>
            {problems.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Still needed: {problems.slice(0, 4).join("; ")}{problems.length > 4 ? ` and ${problems.length - 4} more` : ""}.
              </div>
            )}
            <button className="btn btn-primary" onClick={save} disabled={busy || problems.length > 0}>
              {busy ? "Saving…" : `Enter ${chosen.length} bills as purchases`}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Tile({ k, v }: { k: string; v: string }) {
  return (
    <div className="card card-pad">
      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{k}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{v}</div>
    </div>
  );
}
