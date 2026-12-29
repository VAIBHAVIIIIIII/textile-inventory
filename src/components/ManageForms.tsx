"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addCategory, addGodown, addNumberedRacks, addSpot, removeCategory, removeGodown, renameLocation, savePrinter, setRackActive } from "@/app/actions/admin";
import { Banner, type BannerState } from "./Banner";
import { useT } from "./lang";

type Res = { ok: boolean; error?: string };
function useDo() {
  const router = useRouter();
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const run = async (p: Promise<Res>, ok: string) => {
    setBusy(true);
    const r = await p;
    setBusy(false);
    setBanner(r.ok ? { kind: "ok", text: ok } : { kind: "error", text: r.error ?? "" });
    if (r.ok) router.refresh();
    return r.ok;
  };
  return { banner, setBanner, busy, run };
}

export type Loc = { id: number; code: string; name: string | null; pieces: number };

export function LocationsManage({ racks, spots }: { racks: Loc[]; spots: Loc[] }) {
  const { t } = useT();
  const { banner, busy, run } = useDo();
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("39");
  const [spot, setSpot] = useState("");
  const [short, setShort] = useState("");
  const [q, setQ] = useState("");
  const match = (l: Loc) => !q || l.code.includes(q.toUpperCase()) || (l.name ?? "").toLowerCase().includes(q.toLowerCase());
  const Item = ({ l }: { l: Loc }) => (
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm transition hover:border-slate-300">
      <span className="code w-24 shrink-0">{l.code}</span>
      {l.name !== null ? (
        <input defaultValue={l.name} onBlur={(e) => e.target.value !== l.name && run(renameLocation(l.id, e.target.value), t("Saved"))} className="input input-sm !min-h-7 min-w-0 flex-1 !py-0.5" aria-label={t("Name")} />
      ) : <span className="flex-1" />}
      <span className="shrink-0 text-xs text-slate-500">{l.pieces ? t("{n} pieces", { n: l.pieces }) : t("Empty")}</span>
      <button disabled={busy || l.pieces > 0} title={l.pieces ? t("Move the pieces out first") : undefined} onClick={() => run(setRackActive(l.id, false), t("{code} removed", { code: l.code }))} className="shrink-0 rounded px-1.5 text-slate-400 hover:bg-rose-50 hover:text-ret disabled:opacity-30" aria-label={t("Remove {code}", { code: l.code })}>✕</button>
    </div>
  );
  return (
    <div className="space-y-3">
      <Banner state={banner} />
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200">
          <div className="mb-1.5 text-sm font-semibold">Add numbered locations</div>
          <div className="flex items-end gap-1.5">
            <label className="block w-20"><span className="label">{t("From")}</span><input value={from} onChange={(e) => setFrom(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="input input-sm" /></label>
            <label className="block w-20"><span className="label">{t("To")}</span><input value={to} onChange={(e) => setTo(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="input input-sm" /></label>
            <button disabled={busy} onClick={() => run(addNumberedRacks({ from: Number(from), to: Number(to) }), `Racks K-${from.padStart(2, "0")} to K-${to.padStart(2, "0")} are ready`)} className="btn btn-sm btn-primary">{t("Add")}</button>
          </div>
          <p className="mt-1 text-xs text-slate-500">Creates locations K-01, K-02… Existing locations remain unchanged.</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200">
          <div className="mb-1.5 text-sm font-semibold">{t("Add an open area")}</div>
          <div className="flex items-end gap-1.5">
            <label className="block flex-1"><span className="label">{t("Name")}</span><input value={spot} onChange={(e) => setSpot(e.target.value)} placeholder={t("Open area 3")} className="input input-sm" /></label>
            <label className="block w-24"><span className="label">{t("Short code")}</span><input value={short} onChange={(e) => setShort(e.target.value.toUpperCase())} placeholder="OPENC" className="input input-sm" /></label>
            <button disabled={busy} onClick={async () => { if (await run(addSpot({ name: spot, short }), t("Saved"))) { setSpot(""); setShort(""); } }} className="btn btn-sm btn-primary">{t("Add")}</button>
          </div>
        </div>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search a location")} className="input input-sm max-w-xs" />
      <div className="section-title !mb-1">{t("Open areas")} · {spots.length}</div>
      <div className="grid gap-1.5 sm:grid-cols-2">{spots.filter(match).map((l) => <Item key={l.id} l={l} />)}</div>
      <div className="section-title !mb-1">{t("Racks")} · {racks.length}</div>
      <div className="manage-racks-grid grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">{racks.filter(match).map((l) => <Item key={l.id} l={l} />)}</div>
    </div>
  );
}

export function CategoriesManage({ categories }: { categories: string[] }) {
  const { t } = useT();
  const { banner, busy, run } = useDo();
  const [c, setC] = useState("");
  return (
    <div className="space-y-2">
      <Banner state={banner} />
      <div className="flex flex-wrap gap-1.5">
        {categories.map((x) => (
          <span key={x} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-3 pr-1 text-sm font-semibold">
            {x}
            <button disabled={busy} onClick={() => run(removeCategory(x), t("{c} removed", { c: x }))} className="rounded-full px-1.5 text-slate-400 hover:bg-rose-100 hover:text-ret" aria-label={t("Remove {c}", { c: x })}>✕</button>
          </span>
        ))}
      </div>
      <form className="flex gap-1.5" onSubmit={async (e) => { e.preventDefault(); if (await run(addCategory(c), t("Saved"))) setC(""); }}>
        <input value={c} onChange={(e) => setC(e.target.value)} placeholder={t("New category")} className="input input-sm max-w-48" />
        <button disabled={busy || !c.trim()} className="btn btn-sm btn-primary">{t("Add")}</button>
      </form>
    </div>
  );
}

export function GodownsManage({ godowns }: { godowns: { key: string; label: string; pieces: number }[] }) {
  const { t } = useT();
  const { banner, busy, run } = useDo();
  const [g, setG] = useState("");
  return (
    <div className="space-y-2">
      <Banner state={banner} />
      {godowns.map((x) => (
        <div key={x.key} className="flex items-center gap-2 rounded-lg border border-cyan-200 bg-white px-2.5 py-1.5 text-sm">
          <span className="flex-1 font-semibold">{t(x.label)}</span>
          <span className="text-xs text-slate-500">{t("{n} pieces", { n: x.pieces })}</span>
          {x.key !== "vadgaon" && <button disabled={busy || x.pieces > 0} onClick={() => run(removeGodown(x.key), t("Saved"))} className="rounded px-1.5 text-slate-400 hover:bg-rose-50 hover:text-ret disabled:opacity-30">✕</button>}
        </div>
      ))}
      <form className="flex gap-1.5" onSubmit={async (e) => { e.preventDefault(); if (await run(addGodown(g), t("Saved"))) setG(""); }}>
        <input value={g} onChange={(e) => setG(e.target.value)} placeholder={t("Godown 3")} className="input input-sm max-w-48" />
        <button disabled={busy || !g.trim()} className="btn btn-sm btn-primary">{t("Add")}</button>
      </form>
      <p className="text-xs text-slate-500">{t("A godown has no locations inside it. Pieces sent there stay in stock.")}</p>
    </div>
  );
}

export function PrinterManage({ host, port }: { host: string; port: number }) {
  const { t } = useT();
  const { banner, busy, run } = useDo();
  const [h, setH] = useState(host);
  const [p, setP] = useState(String(port));
  return (
    <div className="space-y-2">
      <Banner state={banner} />
      <div className="flex flex-wrap items-end gap-1.5">
        <label className="block w-44"><span className="label">{t("Printer IP address")}</span><input value={h} onChange={(e) => setH(e.target.value)} placeholder="192.168.1.50" className="input input-sm font-mono" /></label>
        <label className="block w-20"><span className="label">{t("Port")}</span><input value={p} onChange={(e) => setP(e.target.value.replace(/\D/g, ""))} className="input input-sm font-mono" /></label>
        <button disabled={busy} onClick={() => run(savePrinter({ host: h, port: Number(p) || 9100 }), t("Saved"))} className="btn btn-sm btn-primary">{t("Save")}</button>
      </div>
      <p className="text-xs text-slate-500">{t("For a label printer that speaks ZPL (Zebra, or TSC and Xprinter set to ZPL) on the shop Wi-Fi. The computer running the app must be on the same Wi-Fi. Then Print labels shows a Wi-Fi printer button. Leave empty to print from the browser.")}</p>
    </div>
  );
}
