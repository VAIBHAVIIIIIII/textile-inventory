"use client";
import { useT } from "./lang";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveUser, saveMerchant, saveSettings } from "@/app/actions/admin";
import type { Destination } from "@/lib/settings";

type Msg = { ok: boolean; text: string } | null;
const MsgBox = ({ msg }: { msg: Msg }) => (msg ? <div className={`rounded-xl p-3 font-bold ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>{msg.text}</div> : null);

type U = { id: number; name: string; phone: string | null; role: "OWNER" | "SUPERVISOR" | "STAFF"; active: boolean };

export function UsersEditor({ users, me }: { users: U[]; me: number }) {
  const { t } = useT();
  const router = useRouter();
  const [edit, setEdit] = useState<(Omit<U, "id" | "phone"> & { id?: number; phone: string; pin: string }) | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <section className="settings-people card card-pad space-y-3">
      <div className="flex items-center justify-between">
        <h2>{t("People and PINs")}</h2>
        <button className="btn" onClick={() => setEdit({ name: "", phone: "", role: "STAFF", active: true, pin: "" })}>{t("+ Add person")}</button>
      </div>
      <p className="text-base text-slate-600">{t("Staff can scan, cut, send and return. Supervisors also see the daily view and reprint labels. Only the owner sees the mill's numbers and these settings.")}</p>
      <MsgBox msg={msg} />
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("Name")}</th><th>{t("Phone")}</th><th>{t("Role")}</th><th>{t("Login")}</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "opacity-50"}>
                <td className="font-bold">{u.name}{u.id === me && ` (${t("you")})`}</td>
                <td>{u.phone ?? "—"}</td>
                <td>{t({ OWNER: "Owner or partner", SUPERVISOR: "Supervisor", STAFF: "Staff" }[u.role])}</td>
                <td>{u.active ? t("On") : t("Off")}</td>
                <td className="text-right"><button className="btn btn-sm" onClick={() => setEdit({ ...u, phone: u.phone ?? "", pin: "" })}>{t("Edit")}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <div className="grid gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:grid-cols-5">
          <label className="block"><span className="label">{t("Name")}</span><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} className="input input-sm" /></label>
          <label className="block"><span className="label">{t("Phone")}</span><input value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} className="input input-sm" /></label>
          <label className="block"><span className="label">{t("Role")}</span>
            <select value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as U["role"] })} className="input input-sm">
              <option value="STAFF">{t("Staff")}</option><option value="SUPERVISOR">{t("Supervisor")}</option><option value="OWNER">{t("Owner or partner (sees mill numbers)")}</option>
            </select>
          </label>
          <label className="block"><span className="label">{edit.id ? t("New PIN (blank = keep)") : t("PIN (4 digits)")}</span><input value={edit.pin} onChange={(e) => setEdit({ ...edit, pin: e.target.value.replace(/\D/g, "").slice(0, 4) })} inputMode="numeric" className="input input-sm" /></label>
          <label className="flex items-center gap-2 pt-6 font-bold"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} className="h-6 w-6" /> {t("Login on")}</label>
          <div className="flex gap-2 sm:col-span-5">
            <button disabled={pending} className="btn btn-primary" onClick={() => start(async () => {
              const r = await saveUser({ ...edit, pin: edit.pin || undefined });
              setMsg(r.ok ? { ok: true, text: t("Saved {name}", { name: edit.name }) } : { ok: false, text: r.error });
              if (r.ok) { setEdit(null); router.refresh(); }
            })}>{t("Save")}</button>
            <button className="btn" onClick={() => setEdit(null)}>{t("Cancel")}</button>
          </div>
        </div>
      )}
    </section>
  );
}

type SettingsInit = { trimM: string; trimSuiting: boolean; alertDays: number; categories: string; platforms: string; dispatchTypes: string; returnReasons: string; destinations: Destination[] };

export function SettingsEditor({ initial }: { initial: SettingsInit }) {
  const { t } = useT();
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const setD = (i: number, patch: Partial<Destination>) => setV({ ...v, destinations: v.destinations.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  return (
    <section className="settings-config card card-pad space-y-4">
      <h2>{t("Lists and numbers")}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block"><span className="label">{t("Sample cut, when ticked for a roll (m)")}</span><input value={v.trimM} onChange={(e) => setV({ ...v, trimM: e.target.value })} inputMode="decimal" className="input" /></label>
        <label className="block"><span className="label">{t("Flag samples out longer than (days)")}</span><input value={v.alertDays} onChange={(e) => setV({ ...v, alertDays: Number(e.target.value.replace(/\D/g, "")) || 0 })} inputMode="numeric" className="input" /></label>
        <label className="block"><span className="label">{t("Categories (comma between)")}</span><input value={v.categories} onChange={(e) => setV({ ...v, categories: e.target.value })} className="input" /></label>
        <label className="block"><span className="label">{t("Online sites")}</span><input value={v.platforms} onChange={(e) => setV({ ...v, platforms: e.target.value })} className="input" /></label>
        <label className="block"><span className="label">{t("Dispatch types (comma between)")}</span><input value={v.dispatchTypes} onChange={(e) => setV({ ...v, dispatchTypes: e.target.value })} className="input" /></label>
        <label className="block"><span className="label">{t("Return reasons (one per line)")}</span><textarea value={v.returnReasons} onChange={(e) => setV({ ...v, returnReasons: e.target.value })} rows={4} className="input" /></label>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("Destination or warehouse")}</th><th>{t("What to write down")}</th><th>{t("Must write")}</th><th>{t("Flag if out long")}</th><th>{t("Suiting can go")}</th></tr></thead>
          <tbody>
            {v.destinations.map((d, i) => (
              <tr key={d.key}>
                <td><div className="flex items-center gap-2"><input value={d.label} onChange={(e) => setD(i, { label: e.target.value })} className="input input-sm" />{d.store && <span className="pill bg-cyan-50 text-cyan-800">{t("Warehouse")}</span>}</div></td>
                <td><input value={d.refLabel} onChange={(e) => setD(i, { refLabel: e.target.value })} className="input input-sm" /></td>
                <td><input type="checkbox" checked={d.refRequired} onChange={(e) => setD(i, { refRequired: e.target.checked })} className="h-6 w-6" /></td>
                <td><input type="checkbox" checked={d.watch} onChange={(e) => setD(i, { watch: e.target.checked })} className="h-6 w-6" /></td>
                <td><input type="checkbox" checked={d.suiting} onChange={(e) => setD(i, { suiting: e.target.checked })} className="h-6 w-6" /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-sm" onClick={() => {
        const n = v.destinations.filter((d) => d.store).length + 1;
        let key = `wh${n}`;
        while (v.destinations.some((d) => d.key === key)) key = `wh${Number(key.slice(2)) + 1}`;
        setV({ ...v, destinations: [...v.destinations, { key, label: `Warehouse ${n}`, refLabel: "Note (if any)", refRequired: false, watch: false, suiting: true, store: true }] });
      }}>{t("+ Add a warehouse")}</button>
      <p className="text-sm text-slate-500">{t("A warehouse has no locations inside it: pieces sent there stay in stock until they are sent on or brought back. Save settings after adding one.")}</p>
      <MsgBox msg={msg} />
      <button disabled={pending} className="btn btn-primary btn-lg" onClick={() => start(async () => {
        const r = await saveSettings(v);
        setMsg(r.ok ? { ok: true, text: t("Settings saved") } : { ok: false, text: r.error });
        if (r.ok) router.refresh();
      })}>{t("Save settings")}</button>
    </section>
  );
}

type M = { id?: number; name: string; gstin: string; phone: string; city: string };

export function MerchantsEditor({ merchants }: { merchants: (M & { id: number })[] }) {
  const { t } = useT();
  const router = useRouter();
  const [edit, setEdit] = useState<M | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <section className="settings-merchants card card-pad space-y-3">
      <div className="flex items-center justify-between">
        <h2>{t("Merchants (suppliers)")}</h2>
        <button className="btn" onClick={() => setEdit({ name: "", gstin: "", phone: "", city: "" })}>{t("+ Add merchant")}</button>
      </div>
      <MsgBox msg={msg} />
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("Name")}</th><th>GSTIN</th><th>{t("Phone")}</th><th>{t("City")}</th><th></th></tr></thead>
          <tbody>
            {merchants.map((x) => (
              <tr key={x.id}><td className="font-bold">{x.name}</td><td className="font-mono">{x.gstin || "—"}</td><td>{x.phone || "—"}</td><td>{x.city || "—"}</td><td className="text-right"><button className="btn btn-sm" onClick={() => setEdit(x)}>{t("Edit")}</button></td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <div className="grid gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200 sm:grid-cols-4">
          {(["name", "gstin", "phone", "city"] as const).map((k) => (
            <label key={k} className="block"><span className="label">{t({ name: "Name", gstin: "GSTIN", phone: "Phone", city: "City" }[k])}</span><input value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} className="input input-sm" /></label>
          ))}
          <div className="flex gap-2 sm:col-span-4">
            <button disabled={pending} className="btn btn-primary" onClick={() => start(async () => {
              const r = await saveMerchant(edit);
              setMsg(r.ok ? { ok: true, text: t("Saved {name}", { name: edit.name }) } : { ok: false, text: r.error });
              if (r.ok) { setEdit(null); router.refresh(); }
            })}>{t("Save")}</button>
            <button className="btn" onClick={() => setEdit(null)}>{t("Cancel")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
