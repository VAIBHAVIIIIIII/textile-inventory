"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  addToDeliveryAction, cancelDeliveryAction, createDeliveryAction, dispatchDeliveryAction, findCustomers, removeFromDeliveryAction, updateDeliveryAction,
} from "@/app/actions/dispatch";
import type { DispositionExpectation } from "@/lib/services/tracking";
import { mtr } from "@/lib/meters";
import { ItemThumbnail } from "./ItemThumbnail";
import { ScanBox } from "./ScanBox";
import { Banner, type BannerState } from "./Banner";
import { beep } from "./feedback";
import { useT } from "./lang";
import { ConnectionNotice, useFloorRequest } from "./ConnectionNotice";

type Cust = { id: number; customerNo: string; name: string; phone: string | null };

/** Pick a customer by name, phone or customer no., or type a new one (they get the next customer no.). */
function CustomerPick({ value, onChange }: { value: { id?: number; name: string; phone: string; label?: string }; onChange: (v: { id?: number; name: string; phone: string; label?: string }) => void }) {
  const { t } = useT();
  const [hits, setHits] = useState<Cust[]>([]);
  useEffect(() => {
    if (value.id || value.name.trim().length < 2) { setHits([]); return; }
    const h = setTimeout(() => findCustomers(value.name).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(h);
  }, [value.name, value.id]);
  if (value.id) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
        <span className="font-semibold">{value.label}</span>
        <button type="button" className="ml-auto text-xs font-semibold text-slate-500 hover:text-ink" onClick={() => onChange({ name: "", phone: "" })}>{t("Change")}</button>
      </div>
    );
  }
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <label className="relative block">
        <span className="label">{t("Customer name")}</span>
        <input value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} autoComplete="off" className="input input-sm" placeholder={t("Name, phone or C-0001")} />
        {hits.length > 0 && (
          <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
            {hits.map((c) => (
              <button type="button" key={c.id} onClick={() => onChange({ id: c.id, name: c.name, phone: c.phone ?? "", label: `${c.name} · ${c.customerNo}${c.phone ? ` · ${c.phone}` : ""}` })} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50">
                <b>{c.name}</b> <span className="code text-xs text-slate-500">{c.customerNo}</span> <span className="text-slate-500">{c.phone}</span>
              </button>
            ))}
          </div>
        )}
      </label>
      <label className="block"><span className="label">{t("Customer phone")}</span><input value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} inputMode="tel" className="input input-sm" /></label>
    </div>
  );
}

export function NewDelivery({ dispatchTypes, addCode, expected }: { dispatchTypes: string[]; addCode?: string; expected?: DispositionExpectation }) {
  const { t } = useT();
  const [cust, setCust] = useState<{ id?: number; name: string; phone: string; label?: string }>({ name: "", phone: "" });
  const [invoiceNo, setInvoiceNo] = useState("");
  const [type, setType] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<BannerState>(null);
  const request = useFloorRequest(setBusy, setBanner);
  const go = async () => {
    const r = await request(() => createDeliveryAction({ customerId: cust.id ?? null, name: cust.name, phone: cust.phone, invoiceNo, dispatchType: type }, addCode, expected), true);
    if (r && !r.ok) setBanner({ kind: "error", text: r.error });
  };
  return (
    <div className="card card-pad space-y-2.5">
      <h2 className="text-base font-bold">{t("New delivery")}{addCode ? ` · ${t("with {code}", { code: addCode })}` : ""}</h2>
      <ConnectionNotice />
      <Banner state={banner} />
      <CustomerPick value={cust} onChange={setCust} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block"><span className="label">{t("Invoice no.")}</span><input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="input input-sm" /></label>
        <label className="block">
          <span className="label">{t("Dispatch type")}</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className="input input-sm">
            <option value="">—</option>
            {dispatchTypes.map((d) => <option key={d} value={d}>{t(d)}</option>)}
          </select>
        </label>
      </div>
      <button onClick={go} disabled={busy} className="btn btn-primary w-full">{t("Start delivery")}</button>
      <p className="text-xs text-slate-500">{t("The app gives the delivery no. (D-0001) and, for a new customer, a customer no. (C-0001).")}</p>
    </div>
  );
}

export function AddToOpen({ no, code, expected }: { no: string; code: string; expected?: DispositionExpectation }) {
  const { t } = useT();
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<BannerState>(null);
  const request = useFloorRequest(setBusy, setBanner);
  return (
    <span className="inline-flex items-center gap-2">
      <button className="btn btn-sm btn-go" disabled={busy} onClick={async () => { const r = await request(() => addToDeliveryAction(no, code, expected), true); if (r?.ok) router.push(`/dispatch/${no}`); else if (r) setMsg(r.error); }}>{t("Add here")}</button>
      {(msg || banner?.text) && <span className="text-xs text-ret">{msg || banner?.text}</span>}
    </span>
  );
}

type Line = { code: string; rollNo: string | null; kind: string; category: string; leftCm: number; where: string };

export function DeliveryDesk({ no, open, lines, header, dispatchTypes }: {
  no: string; open: boolean; lines: Line[]; dispatchTypes: string[];
  header: { invoiceNo: string; dispatchType: string; customer: { id: number; label: string } | null };
}) {
  const { t } = useT();
  const router = useRouter();
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const request = useFloorRequest(setBusy, setBanner);
  const [cust, setCust] = useState<{ id?: number; name: string; phone: string; label?: string }>(header.customer ? { id: header.customer.id, name: "", phone: "", label: header.customer.label } : { name: "", phone: "" });
  const [invoiceNo, setInvoiceNo] = useState(header.invoiceNo);
  const [type, setType] = useState(header.dispatchType);
  const [sure, setSure] = useState<"dispatch" | "cancel" | null>(null);

  const say = (r: { ok: boolean; error?: string; message?: string }) => {
    setBanner(r.ok ? { kind: "ok", text: r.message ?? t("Saved") } : { kind: "error", text: r.error ?? "" });
    beep(r.ok ? "ok" : "error");
    if (r.ok) router.refresh();
  };
  const add = async (code: string) => { const r = await request(() => addToDeliveryAction(no, code), true); if (!r) return false; say(r); };
  const remove = async (code: string) => { const r = await request(() => removeFromDeliveryAction(no, code), true); if (r) say(r); };
  const saveHead = async () => { const r = await request(() => updateDeliveryAction(no, { customerId: cust.id ?? null, name: cust.name, phone: cust.phone, invoiceNo, dispatchType: type }), true); if (r) say(r); };
  const total = lines.reduce((a, l) => a + l.leftCm, 0);

  return (
    <div className="space-y-3">
      <ConnectionNotice />
      <Banner state={banner} onClose={() => setBanner(null)} />
      {open && (
        <div className="card card-pad space-y-2.5">
          <CustomerPick value={cust} onChange={setCust} />
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="block"><span className="label">{t("Invoice no.")}</span><input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="input input-sm" /></label>
            <label className="block">
              <span className="label">{t("Dispatch type")}</span>
              <select value={type} onChange={(e) => setType(e.target.value)} className="input input-sm">
                <option value="">—</option>
                {dispatchTypes.map((d) => <option key={d} value={d}>{t(d)}</option>)}
              </select>
            </label>
            <div className="flex items-end"><button onClick={saveHead} disabled={busy} className="btn btn-sm w-full">{t("Save details")}</button></div>
          </div>
        </div>
      )}
      {open && <ScanBox prompt={t("Scan or type each piece for this delivery")} sub={t("Pieces wait in the open area until the delivery goes")} onScan={add} busy={busy} tone="bg-send" manualScope="send" />}

      <div className="card overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
          <b>{t("Packing list")} · {lines.length} {t("pieces")} · {mtr(total)}</b>
          <span className="flex gap-1.5">
            <Link href={`/dispatch/${no}/packing`} className="btn btn-sm">{t("Print")}</Link>
            <a href={`/api/export/delivery?no=${no}`} className="btn btn-sm">{t("Download")}</a>
          </span>
        </div>
        <table className="tbl">
          <thead><tr><th>{t("Unique no")}</th><th>{t("Roll no.")}</th><th className="num">{t("Meters")}</th><th>{t("category")}</th><th>{t("Location")}</th>{open && <th />}</tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.code}>
                <td><Link href={`/item/${l.code}`} className="flex items-center gap-2 text-brand hover:underline"><ItemThumbnail kind={l.kind} /><span><span className="block text-sm font-semibold text-ink">{t(`k_${l.kind}`)}</span><span className="code text-xs">{l.code}</span></span></Link></td>
                <td className="font-mono">{l.rollNo ?? "—"}</td>
                <td className="num font-semibold">{mtr(l.leftCm)}</td>
                <td>{l.category}</td>
                <td className="font-mono text-xs">{l.where || "—"}</td>
                {open && <td className="text-right"><button onClick={() => remove(l.code)} disabled={busy} className="btn btn-sm destructive-secondary whitespace-nowrap">{t("Take off")}</button></td>}
              </tr>
            ))}
            {!lines.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">{t("No pieces yet.")}</td></tr>}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="card card-pad space-y-2">
          {sure ? (
            <div className="space-y-2">
              <div className="text-sm font-semibold">{sure === "dispatch" ? t("Send all {n} pieces out on {no}? They leave stock.", { n: lines.length, no }) : t("Cancel {no}? Its {n} pieces stay in stock to go back to racks.", { no, n: lines.length })}</div>
              <div className="flex gap-2">
                <button disabled={busy} onClick={async () => { const r = sure === "dispatch" ? await request(() => dispatchDeliveryAction(no), true) : await request(() => cancelDeliveryAction(no), true); if (r) { setSure(null); say(r); } }} className={`btn ${sure === "dispatch" ? "btn-go" : "btn-danger"}`}>{sure === "dispatch" ? t("Yes, dispatch") : t("Yes, cancel it")}</button>
                <button onClick={() => setSure(null)} className="btn">{t("Back")}</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setSure("dispatch")} disabled={!lines.length || !header.customer} className="btn btn-go flex-1">{t("Dispatch now")}</button>
              <button onClick={() => setSure("cancel")} className="btn destructive-secondary">{t("Cancel delivery")}</button>
            </div>
          )}
          {!header.customer && <p className="text-xs text-slate-500">{t("Add the customer and save details before dispatching.")}</p>}
          <p className="text-xs text-slate-500">{t("A piece taken off stays in stock under its own code and roll no. Put it back in a rack.")}</p>
        </div>
      )}
    </div>
  );
}
