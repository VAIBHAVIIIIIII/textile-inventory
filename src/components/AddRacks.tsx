"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addRacks } from "@/app/actions/admin";

/** Add a rack with its shelves: A01 with 4 shelves makes K-A01-1 to K-A01-4. */
export function AddRacks() {
  const router = useRouter();
  const [row, setRow] = useState("");
  const [shelves, setShelves] = useState("4");
  const [godown, setGodown] = useState<"MAIN" | "VADGAON">("MAIN");
  const [msg, setMsg] = useState<{ ok: boolean; text: string; codes?: string[] } | null>(null);
  const [pending, start] = useTransition();
  return (
    <section className="card card-pad space-y-3">
      <h2>Add a rack</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block"><span className="label">Rack name (like A01)</span><input value={row} onChange={(e) => setRow(e.target.value.toUpperCase())} className="input w-40" /></label>
        <label className="block"><span className="label">Shelves</span><input value={shelves} onChange={(e) => setShelves(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className="input w-24" /></label>
        <label className="block"><span className="label">Godown</span>
          <select value={godown} onChange={(e) => setGodown(e.target.value as "MAIN" | "VADGAON")} className="input"><option value="MAIN">Main</option><option value="VADGAON">Vadgaon</option></select>
        </label>
        <button disabled={pending || !row} className="btn btn-primary btn-lg" onClick={() => start(async () => {
          const r = await addRacks({ row, shelves: Number(shelves), godown });
          setMsg(r.ok ? { ok: true, text: `Added ${r.codes.join(", ")}`, codes: r.codes } : { ok: false, text: r.error });
          if (r.ok) { setRow(""); router.refresh(); }
        })}>Add</button>
      </div>
      {msg && (
        <div className={`rounded-xl p-3 font-bold ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-rose-50 text-rose-800"}`}>
          {msg.text} {msg.codes && <a href={`/labels/print?codes=${msg.codes.join(",")}`} className="link ml-2">Print their labels →</a>}
        </div>
      )}
    </section>
  );
}
