"use client";
import Link from "next/link";
import { useState } from "react";

type Channel = { id: number; code: string; name: string };
type Field = { key: string; label: string; required: boolean };
type Preview = { headers: string[]; sample: Record<string, string>[]; rowCount: number; mapping: Record<string, string>; fields: Field[] };
type Result = { rowsTotal: number; created: number; updated: number; skipped: number; unmappedSkus: string[]; errors: string[] };

const SAMPLES: Record<string, { ORDERS: string; RETURNS: string }> = {
  AMAZON: { ORDERS: "amazon-orders.txt", RETURNS: "amazon-returns.csv" },
  FLIPKART: { ORDERS: "flipkart-orders.csv", RETURNS: "flipkart-returns.csv" },
  MEESHO: { ORDERS: "meesho-orders.csv", RETURNS: "meesho-returns.csv" },
};

const WHERE: Record<string, { ORDERS: string; RETURNS: string }> = {
  AMAZON: { ORDERS: "Seller Central › Reports › Fulfilment › All Orders (or Order Reports for seller-shipped orders)", RETURNS: "Seller Central › Reports › Return Reports" },
  FLIPKART: { ORDERS: "Seller Dashboard › Reports › Orders report", RETURNS: "Seller Dashboard › Returns › Download returns" },
  MEESHO: { ORDERS: "Supplier Panel › Orders › Download Order Data", RETURNS: "Supplier Panel › Returns / RTO › Download" },
};

export function ImportWizard({ channels, initialChannelId }: { channels: Channel[]; initialChannelId?: number }) {
  const [channelId, setChannelId] = useState<number>(initialChannelId ?? channels[0]?.id);
  const [kind, setKind] = useState<"ORDERS" | "RETURNS">("ORDERS");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const channel = channels.find((c) => c.id === channelId);

  const reset = () => { setPreview(null); setResult(null); setError(""); };

  async function send(mode: "preview" | "commit") {
    if (!file) { setError("Choose a report file first"); return; }
    setBusy(true); setError("");
    const fd = new FormData();
    fd.set("file", file); fd.set("channelId", String(channelId)); fd.set("kind", kind); fd.set("mode", mode);
    if (mode === "commit") fd.set("mapping", JSON.stringify(mapping));
    try {
      const res = await fetch("/api/import", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Import failed");
      if (mode === "preview") { setPreview(body); setMapping(body.mapping); setResult(null); }
      else { setResult(body.result); }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="card card-pad space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="label">Marketplace</span>
            <select className="input" value={channelId} onChange={(e) => { setChannelId(Number(e.target.value)); reset(); }}>
              {channels.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="label">Report type</span>
            <select className="input" value={kind} onChange={(e) => { setKind(e.target.value as "ORDERS" | "RETURNS"); reset(); }}>
              <option value="ORDERS">Orders</option><option value="RETURNS">Returns / RTO</option>
            </select>
          </label>
          <label className="block">
            <span className="label">Report file (.csv, .txt, .xlsx or .xls)</span>
            <input type="file" accept=".csv,.txt,.tsv,.xlsx,.xls" className="input file:mr-3 file:rounded file:border-0 file:bg-brand-50 file:px-2 file:py-1 file:text-brand-700"
              onChange={(e) => { setFile(e.target.files?.[0] ?? null); reset(); }} />
          </label>
        </div>
        {channel && (
          <p className="text-xs text-slate-500">
            Where to find it: {WHERE[channel.code]?.[kind] ?? "the marketplace's report section"}.{" "}
            {SAMPLES[channel.code] && <a className="link" href={`/api/samples/${SAMPLES[channel.code][kind]}`}>Download a sample file</a>} to try the import.
          </p>
        )}
        {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>}
        <button type="button" className="btn btn-primary" disabled={busy || !file} onClick={() => send("preview")}>
          {busy && !preview ? "Reading…" : "Read file"}
        </button>
      </div>

      {preview && !result && (
        <div className="card card-pad space-y-4">
          <div>
            <h2>Check the columns</h2>
            <p className="text-sm text-slate-500">{preview.rowCount} rows found. Columns were matched by name; change any that are wrong.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {preview.fields.map((f) => (
              <label key={f.key} className="block">
                <span className="label">{f.label}{f.required && " *"}</span>
                <select className={`input ${f.required && !mapping[f.key] ? "border-rose-400" : ""}`} value={mapping[f.key] ?? ""}
                  onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value }))}>
                  <option value="">— not in this file —</option>
                  {preview.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="tbl text-xs">
              <thead><tr>{preview.fields.filter((f) => mapping[f.key]).map((f) => <th key={f.key}>{f.label}</th>)}</tr></thead>
              <tbody>
                {preview.sample.map((r, i) => (
                  <tr key={i}>{preview.fields.filter((f) => mapping[f.key]).map((f) => <td key={f.key} className="max-w-[220px] truncate">{r[mapping[f.key]]}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => send("commit")}>
            {busy ? "Importing…" : `Import ${preview.rowCount} rows into ${channel?.name}`}
          </button>
        </div>
      )}

      {result && (
        <div className="card card-pad space-y-3">
          <h2>Import finished</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Num k="Rows read" v={result.rowsTotal} />
            <Num k={kind === "ORDERS" ? "New orders" : "New returns"} v={result.created} tone="text-emerald-700" />
            <Num k="Updated" v={result.updated} />
            <Num k="Skipped" v={result.skipped} tone={result.skipped ? "text-amber-600" : undefined} />
          </div>
          {result.unmappedSkus.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              {result.unmappedSkus.length} SKU{result.unmappedSkus.length > 1 ? "s aren't" : " isn't"} linked to an article yet, so those orders haven&apos;t taken stock:
              {" "}<span className="font-mono">{result.unmappedSkus.slice(0, 8).join(", ")}</span>.{" "}
              <Link className="font-semibold underline" href={`/channels/skus?channelId=${channelId}`}>Map them now</Link>
            </div>
          )}
          {result.errors.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-slate-600">{result.errors.length} row note{result.errors.length > 1 ? "s" : ""}</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-slate-600">{result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
            </details>
          )}
          <div className="flex gap-2">
            <Link href={kind === "ORDERS" ? `/channels?channel=${channel?.code}` : "/returns"} className="btn btn-primary">
              {kind === "ORDERS" ? "See orders" : "See returns"}
            </Link>
            <button type="button" className="btn" onClick={() => { setFile(null); reset(); }}>Import another</button>
          </div>
        </div>
      )}
    </div>
  );
}

function Num({ k, v, tone }: { k: string; v: number; tone?: string }) {
  return <div className="rounded-lg bg-slate-50 p-3"><div className="label">{k}</div><div className={`text-xl font-semibold ${tone ?? ""}`}>{v}</div></div>;
}
