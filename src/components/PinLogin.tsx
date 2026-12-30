"use client";
import { useT } from "./lang";
import { useState, useTransition } from "react";
import { loginWithPin } from "@/app/actions/auth";

type U = { id: number; name: string; role: "OWNER" | "SUPERVISOR" | "STAFF" };
/** Every PIN is exactly 4 digits, so the pad shows 4 dots and signs in on the fourth. */
const PIN_LEN = 4;
const ROLE = { OWNER: "Owner or partner", SUPERVISOR: "Supervisor", STAFF: "Staff" };
const AVATAR = { OWNER: "bg-indigo-100 text-indigo-700", SUPERVISOR: "bg-emerald-100 text-emerald-700", STAFF: "bg-amber-100 text-amber-800" };

/** Tap your name, then type your PIN on big number keys. No email or spelling needed. */
export function PinLogin({ users, next, demo }: { users: U[]; next: string; demo: boolean }) {
  const { t } = useT();
  const [who, setWho] = useState<U | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const go = (p: string) =>
    start(async () => {
      const r = await loginWithPin(who!.id, p);
      if (r.ok) window.location.href = next;
      else {
        setError(r.error);
        setPin("");
      }
    });

  const press = (d: string) => {
    if (pending) return;
    setError(null);
    if (pin.length >= PIN_LEN) return;
    const p = pin + d;
    setPin(p);
    if (p.length === PIN_LEN) go(p); // the fourth digit signs in, no need to press OK
  };

  if (!who) {
    return (
      <div>
        <h1>{t("Who are you?")}</h1>
        <p className="mt-1 text-[0.9375rem] text-slate-500">{t("Tap your name, then type your PIN.")}</p>
        <div className="account-grid mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {users.map((u) => (
            <button key={u.id} onClick={() => setWho(u)} className="account-choice group flex min-h-20 items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md active:scale-[0.98]">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-bold ${AVATAR[u.role]}`}>{u.name.slice(0, 1).toUpperCase()}</span>
              <span className="min-w-0">
                <span className="block truncate text-[1.0625rem] font-semibold">{u.name}</span>
                <span className="block text-sm text-slate-500">{t(ROLE[u.role])}</span>
              </span>
            </button>
          ))}
          {!users.length && <p className="text-lg">{t("No logins yet. Run the setup in the README first.")}</p>}
        </div>
        {demo && <p className="mt-6 rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-900 ring-1 ring-indigo-100 ring-inset">{t("Demo PINs: owner 1111 · supervisor 2222 · staff 3333")}</p>}
      </div>
    );
  }

  return (
    <div className="pin-sheet mx-auto max-w-sm">
      <button onClick={() => { setWho(null); setPin(""); setError(null); }} className="text-sm font-semibold text-slate-500 hover:text-ink">{t("← Not {name}?", { name: who.name })}</button>
      <div className="mt-4 flex items-center gap-4">
        <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-xl font-bold ${AVATAR[who.role]}`}>{who.name.slice(0, 1).toUpperCase()}</span>
        <div>
          <h1>{who.name}</h1>
          <div className="text-[0.9375rem] text-slate-500">{t("Enter your PIN")}</div>
        </div>
      </div>
      <div className="mt-8 flex justify-center gap-4" aria-label={t("{n} digits typed", { n: pin.length })}>
        {Array.from({ length: PIN_LEN }).map((_, i) => (
          <span key={i} className={`h-4 w-4 rounded-full transition ${i < pin.length ? "scale-110 bg-ink" : "bg-slate-300"}`} />
        ))}
      </div>
      {error && <div className="mt-5 rounded-xl bg-rose-50 p-3 text-center font-semibold text-rose-800 ring-1 ring-rose-200 ring-inset">{error}</div>}
      <div className="pin-keypad mt-8 grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} onClick={() => press(d)} className="h-[72px] rounded-2xl border border-slate-200 bg-white text-2xl font-semibold shadow-sm transition hover:bg-slate-50 active:scale-95">{d}</button>
        ))}
        <button onClick={() => setPin(pin.slice(0, -1))} className="h-[72px] rounded-2xl text-base font-semibold text-slate-500 hover:bg-slate-100 active:scale-95">{t("⌫ Delete")}</button>
        <button onClick={() => press("0")} className="h-[72px] rounded-2xl border border-slate-200 bg-white text-2xl font-semibold shadow-sm transition hover:bg-slate-50 active:scale-95">0</button>
        <button onClick={() => go(pin)} disabled={pin.length < PIN_LEN || pending} className="h-[72px] rounded-2xl bg-ink text-lg font-bold text-white shadow-md transition hover:bg-slate-800 active:scale-95 disabled:opacity-30">
          {pending ? "…" : "OK"}
        </button>
      </div>
      <input
        className="sr-only"
        inputMode="numeric"
        autoFocus
        aria-label={t("PIN")}
        value={pin}
        onChange={(e) => {
          if (pending) return;
          const p = e.target.value.replace(/\D/g, "").slice(0, PIN_LEN);
          setError(null);
          setPin(p);
          if (p.length === PIN_LEN) go(p);
        }}
      />
    </div>
  );
}
