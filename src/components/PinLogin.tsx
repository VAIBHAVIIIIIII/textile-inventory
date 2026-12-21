"use client";
import { useT } from "./lang";
import { useState, useTransition } from "react";
import { loginWithPin } from "@/app/actions/auth";

type U = { id: number; name: string; role: "OWNER" | "SUPERVISOR" | "STAFF" };
const ROLE = { OWNER: "Owner or partner", SUPERVISOR: "Supervisor", STAFF: "Staff" };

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
    const p = (pin + d).slice(0, 6);
    setPin(p);
  };

  if (!who) {
    return (
      <div className="mt-8">
        <h1 className="text-2xl font-extrabold">{t("Who are you?")}</h1>
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {users.map((u) => (
            <button key={u.id} onClick={() => setWho(u)} className="flex min-h-20 items-center gap-4 rounded-2xl bg-white p-4 text-left text-ink shadow hover:bg-blue-50 active:scale-[0.98]">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-xl font-extrabold text-white">{u.name.slice(0, 1).toUpperCase()}</span>
              <span>
                <span className="block text-xl font-extrabold">{u.name}</span>
                <span className="block text-sm text-slate-500">{t(ROLE[u.role])}</span>
              </span>
            </button>
          ))}
          {!users.length && <p className="text-lg">{t("No logins yet. Run the setup in the README first.")}</p>}
        </div>
        {demo && <p className="mt-6 rounded-xl bg-white/10 p-3 text-sm">{t("Demo PINs: owner 1111 · supervisor 2222 · staff 3333")}</p>}
      </div>
    );
  }

  return (
    <div className="mx-auto mt-8 max-w-sm">
      <button onClick={() => { setWho(null); setPin(""); setError(null); }} className="text-base font-bold underline opacity-80">{t("← Not {name}?", { name: who.name })}</button>
      <h1 className="mt-3 text-2xl font-extrabold">{who.name}</h1>
      <div className="text-lg opacity-80">{t("Enter your PIN")}</div>
      <div className="mt-4 flex justify-center gap-3" aria-label={t("{n} digits typed", { n: pin.length })}>
        {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
          <span key={i} className={`h-5 w-5 rounded-full border-2 border-white ${i < pin.length ? "bg-white" : ""}`} />
        ))}
      </div>
      {error && <div className="mt-4 rounded-xl bg-rose-600 p-3 text-center text-lg font-bold">{error}</div>}
      <div className="mt-6 grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} onClick={() => press(d)} className="h-20 rounded-2xl bg-white text-3xl font-extrabold text-ink active:scale-95">{d}</button>
        ))}
        <button onClick={() => setPin(pin.slice(0, -1))} className="h-20 rounded-2xl bg-white/15 text-lg font-bold active:scale-95">{t("⌫ Delete")}</button>
        <button onClick={() => press("0")} className="h-20 rounded-2xl bg-white text-3xl font-extrabold text-ink active:scale-95">0</button>
        <button onClick={() => go(pin)} disabled={pin.length < 4 || pending} className="h-20 rounded-2xl bg-emerald-500 text-xl font-extrabold text-white active:scale-95 disabled:opacity-40">
          {pending ? "…" : "OK ✓"}
        </button>
      </div>
      <input
        className="sr-only"
        inputMode="numeric"
        autoFocus
        aria-label={t("PIN")}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
        onKeyDown={(e) => { if (e.key === "Enter" && pin.length >= 4) go(pin); }}
      />
    </div>
  );
}
