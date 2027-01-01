"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  addDeliveryNoteAction, addToDeliveryAction, cancelDeliveryAction, createDeliveryAction, dispatchDeliveryAction, findCustomers, removeFromDeliveryAction, updateDeliveryAction,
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
type CustValue = { id?: number; name: string; code: string; phone: string; label?: string };
const EMPTY: CustValue = { name: "", code: "", phone: "" };

/**
 * The customer is known by name and/or customer code (the client, Jan 1). A new customer gets the
 * code typed, or the next one (C-0001). The phone is optional and only the owner sees it.
 */
function CustomerPick({ value, onChange, owner }: { value: CustValue; onChange: (v: CustValue) => void; owner: boolean }) {
  const { t } = useT();
  const [hits, setHits] = useState<Cust[]>([]);
  const q = value.name.trim().length >= 2 ? value.name : value.code.trim().length >= 1 ? value.code : "";
  useEffect(() => {
    if (value.id || !q) { setHits([]); return; }
    const h = setTimeout(() => findCustomers(q).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(h);
  }, [q, value.id]);
  if (value.id) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
        <span className="font-semibold">{value.label}</span>
        <button type="button" className="ml-auto text-xs font-semibold text-slate-500 hover:text-ink" onClick={() => onChange(EMPTY)}>{t("Change")}</button>
      </div>
    );
  }
  return (
    <div className="relative">
      <div className={`grid gap-2 ${owner ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
        <label className="block"><span className="label">{t("Customer name")}</span><input value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} autoComplete="off" className="input input-sm" /></label>
        <label className="block"><span className="label">{t("Customer code")}</span><input value={value.code} onChange={(e) => onChange({ ...value, code: e.target.value.toUpperCase() })} autoComplete="off" placeholder={t("Empty: next code")} className="input input-sm font-mono" /></label>
        {owner && <label className="block"><span className="label">{t("Phone (optional, owner only)")}</span><input value={value.phone} onChange={(e) => onChange({ ...value, phone: e.target.value })} inputMode="tel" className="input input-sm" /></label>}
      </div>
      {hits.length > 0 && (
        <div className="absolute z-20 mt-1 w-full max-w-md overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
          {hits.map((c) => (
            <button type="button" key={c.id} onClick={() => onChange({ id: c.id, name: c.name, code: c.customerNo, phone: "", label: `${c.name} · ${c.customerNo}${c.phone ? ` · ${c.phone}` : ""}` })} className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50">
              <b>{c.name}</b> <span className="code text-xs text-slate-500">{c.customerNo}</span> {c.phone && <span className="text-slate-500">{c.phone}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const custInput = (c: CustValue) => ({ customerId: c.id ?? null, name: c.name, customerNo: c.id ? null : c.code, phone: c.phone });

export function NewDelivery({ dispatchTypes, addCode, expected, owner = false }: { dispatchTypes: string[]; addCode?: string; expected?: DispositionExpectation; owner?: boolean }) {
  const { t } = useT();
  const [cust, setCust] = useState<CustValue>(EMPTY);
  const [type, setType] = useState("");
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<BannerState>(null);
  const request = useFloorRequest(setBusy, setBanner);
  const go = async () => {
    const r = await request(() => createDeliveryAction({ ...custInput(cust), dispatchType: type }, addCode, expected), true);
    if (r && !r.ok) setBanner({ kind: "error", text: r.error });
  };
  return (
    <div className="card card-pad space-y-2.5">
      <h2 className="text-base font-bold">{t("New delivery")}{addCode ? ` · ${t("with {code}", { code: addCode })}` : ""}</h2>
      <ConnectionNotice />
      <Banner state={banner} />
      <CustomerPick value={cust} onChange={setCust} owner={owner} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="label">{t("Dispatch type")}</span>
          <select value={type} onChange={(e) => setType(e.target.value)} className="input input-sm">
            <option value="">—</option>
            {dispatchTypes.map((d) => <option key={d} value={d}>{t(d)}</option>)}
          </select>
        </label>
      </div>
      <button onClick={go} disabled={busy} className="btn btn-primary w-full">{t("Start delivery")}</button>
      <p className="text-xs text-slate-500">{t("The app gives the delivery no. (D-0001). The invoice no. is added later as a comment.")}</p>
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

export type Note = { text: string; by: string; at: string };

export function DeliveryDesk({ no, open, lines, header, dispatchTypes, notes, owner = false }: {
  no: string; open: boolean; lines: Line[]; dispatchTypes: string[]; notes: Note[]; owner?: boolean;
  header: { dispatchType: string; customer: { id: number; label: string } | null };
}) {
  const { t } = useT();
  const router = useRouter();
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const request = useFloorRequest(setBusy, setBanner);
  const [cust, setCust] = useState<CustValue>(header.customer ? { ...EMPTY, id: header.customer.id, label: header.customer.label } : EMPTY);
  const [note, setNote] = useState("");
  const [type, setType] = useState(header.dispatchType);
  const [sure, setSure] = useState<"dispatch" | "cancel" | null>(null);

  const say = (r: { ok: boolean; error?: string; message?: string }) => {
    setBanner(r.ok ? { kind: "ok", text: r.message ?? t("Saved") } : { kind: "error", text: r.error ?? "" });
    beep(r.ok ? "ok" : "error");
    if (r.ok) router.refresh();
  };
  const add = async (code: string) => { const r = await request(() => addToDeliveryAction(no, code), true); if (!r) return false; say(r); };
  const remove = async (code: string) => { const r = await request(() => removeFromDeliveryAction(no, code), true); if (r) say(r); };
  const saveHead = async () => { const r = await request(() => updateDeliveryAction(no, { ...custInput(cust), dispatchType: type }), true); if (r) say(r); };
  const addNote = async () => { const r = await request(() => addDeliveryNoteAction(no, note), true); if (r) { say(r); if (r.ok) setNote(""); } };
  const total = lines.reduce((a, l) => a + l.leftCm, 0);

  return (
    <div className="space-y-3">
      <ConnectionNotice />
      <Banner state={banner} onClose={() => setBanner(null)} />
      {open && (
        <div className="card card-pad space-y-2.5">
          <CustomerPick value={cust} onChange={setCust} owner={owner} />
          <div className="grid gap-2 sm:grid-cols-2">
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
              <div className="text-sm font-semibold">{sure === "dispatch" ? t("Make delivery {no} with all {n} pieces? They leave stock.", { n: lines.length, no }) : t("Cancel {no}? Its {n} pieces stay in stock to go back to racks.", { no, n: lines.length })}</div>
              <div className="flex gap-2">
                <button disabled={busy} onClick={async () => { const r = sure === "dispatch" ? await request(() => dispatchDeliveryAction(no), true) : await request(() => cancelDeliveryAction(no), true); if (r) { setSure(null); say(r); } }} className={`btn ${sure === "dispatch" ? "btn-go" : "btn-danger"}`}>{sure === "dispatch" ? t("Yes, delivery made") : t("Yes, cancel it")}</button>
                <button onClick={() => setSure(null)} className="btn">{t("Back")}</button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setSure("dispatch")} disabled={!lines.length || !header.customer} className="btn btn-go flex-1">{t("Delivery made")}</button>
              <button onClick={() => setSure("cancel")} className="btn destructive-secondary">{t("Cancel delivery")}</button>
            </div>
          )}
          {!header.customer && <p className="text-xs text-slate-500">{t("Add the customer's name or code and save details first.")}</p>}
          <p className="text-xs text-slate-500">{t("A piece taken off stays in stock under its own code and roll no. Put it back in a rack.")}</p>
        </div>
      )}

      <section className="card card-pad space-y-2">
        <h2 className="text-base font-bold">{t("Comments")}</h2>
        {notes.length ? (
          <ul className="space-y-1.5">
            {notes.map((n, i) => (
              <li key={i} className="animate-in rounded-lg bg-slate-50 px-3 py-2 text-sm ring-1 ring-slate-200">
                <div>{n.text}</div>
                <div className="mt-0.5 text-xs text-slate-500">{n.by} · {n.at}</div>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-500">{t("No comments yet.")}</p>}
        <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); addNote(); }}>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={t("Invoice no., challan no., cancelled…")} className="input input-sm" />
          <button disabled={busy || !note.trim()} className="btn btn-sm btn-primary">{t("Add")}</button>
        </form>
        <p className="text-xs text-slate-500">{t("Add a comment any time, even after the delivery is made. It keeps who wrote it and when.")}</p>
      </section>
    </div>
  );
}
