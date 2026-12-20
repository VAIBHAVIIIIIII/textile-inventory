"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addRacks, addSpot } from "@/app/actions/admin";

type Msg = { ok: boolean; text: string; codes?: string[] } | null;

function Result({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <div className={`rounded-xl p-3 font-bold ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
      {msg.text} {msg.codes && <a href={`/labels/print?codes=${msg.codes.join(",")}`} className="link ml-2">Print their labels →</a>}
    </div>
  );
}

/**
 * Add a rack with its shelves (A01 with 4 shelves makes K-A01-1 to K-A01-4), or a spot that isn't
 * a rack, like the open area or under the cutting table (OPEN makes K-OPEN-1).
 */
export function AddRacks() {
  const router = useRouter();
  const [row, setRow] = useState("");
  const [shelves, setShelves] = useState("4");
  const [msg, setMsg] = useState<Msg>(null);
  const [spotName, setSpotName] = useState("");
  const [spotShort, setSpotShort] = useState("");
  const [spotMsg, setSpotMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card card-pad space-y-3">
        <h2>Add a rack</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block"><span className="label">Rack name (like A01)</span><input value={row} onChange={(e) => setRow(e.target.value.toUpperCase())} className="input w-40" /></label>
          <label className="block"><span className="label">Shelves</span><input value={shelves} onChange={(e) => setShelves(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="input w-24" /></label>
          <button disabled={pending || !row} className="btn btn-primary btn-lg" onClick={() => start(async () => {
            const r = await addRacks({ row, shelves: Number(shelves) });
            setMsg(r.ok ? { ok: true, text: `Added ${r.codes.join(", ")}`, codes: r.codes } : { ok: false, text: r.error });
            if (r.ok) { setRow(""); router.refresh(); }
          })}>Add</button>
        </div>
        <Result msg={msg} />
      </section>
      <section className="card card-pad space-y-3">
        <h2>Add a spot</h2>
        <p className="text-base text-slate-600">A place that isn&apos;t a rack, like the open area or under the cutting table. It gets a label and is scanned like a rack.</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block"><span className="label">Name</span><input value={spotName} onChange={(e) => setSpotName(e.target.value)} placeholder="Open area" className="input w-56" /></label>
          <label className="block"><span className="label">Short code</span><input value={spotShort} onChange={(e) => setSpotShort(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} placeholder="OPEN" className="input w-32" /></label>
          <button disabled={pending || !spotName || !spotShort} className="btn btn-primary btn-lg" onClick={() => start(async () => {
            const r = await addSpot({ name: spotName, short: spotShort });
            setSpotMsg(r.ok ? { ok: true, text: `Added ${r.codes.join(", ")}`, codes: r.codes } : { ok: false, text: r.error });
            if (r.ok) { setSpotName(""); setSpotShort(""); router.refresh(); }
          })}>Add</button>
        </div>
        <Result msg={spotMsg} />
      </section>
    </div>
  );
}
