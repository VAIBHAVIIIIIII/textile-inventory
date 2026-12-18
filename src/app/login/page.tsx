import { login } from "../actions/auth";
import { shop } from "@/lib/config";
import { SubmitButton } from "@/components/SubmitButton";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 via-brand-700 to-brand-500 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <div className="text-xs uppercase tracking-widest text-slate-400">Textile inventory</div>
        <h1 className="mt-1 text-2xl">{shop.name}</h1>
        <p className="mt-1 text-sm text-slate-500">Sign in to manage stock, bills and online orders.</p>
        {sp.error && <div className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{sp.error}</div>}
        <form action={login} className="mt-6 space-y-4">
          <input type="hidden" name="next" value={sp.next ?? ""} />
          <label className="block">
            <span className="label">Email</span>
            <input name="email" type="email" required autoComplete="username" className="input" />
          </label>
          <label className="block">
            <span className="label">Password</span>
            <input name="password" type="password" required autoComplete="current-password" className="input" />
          </label>
          <SubmitButton className="btn btn-primary w-full" pendingText="Signing in…">Sign in</SubmitButton>
        </form>
        <p className="mt-4 text-center text-xs text-slate-500"><a href="/welcome" className="link">See how it works</a></p>
        {process.env.DEMO_MODE !== "0" && (
          <p className="mt-6 rounded-lg bg-slate-50 p-3 text-xs text-slate-500">
            Demo logins: <b>owner@demo.in</b> / owner123 · <b>staff@demo.in</b> / staff123
          </p>
        )}
      </div>
    </main>
  );
}
