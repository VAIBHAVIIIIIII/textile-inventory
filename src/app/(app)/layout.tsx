import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getLang } from "@/lib/lang";
import { LangProvider } from "@/components/lang";
import { LangSwitch } from "@/components/LangSwitch";
import { IconHome } from "@/components/icons";
import { logout } from "../actions/auth";
import { translate } from "@/lib/i18n";

const ROLE = { OWNER: "Owner or partner", SUPERVISOR: "Supervisor", STAFF: "Staff" } as const;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const lang = await getLang();
  return (
    <LangProvider lang={lang}>
      <header className="no-print sticky top-0 z-30 bg-ink text-white shadow">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-3 py-2 sm:px-4">
          <Link href="/" className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/10" aria-label={translate(lang, "home")}>
            <IconHome className="h-7 w-7" />
            <span className="text-lg font-extrabold tracking-tight">RollCall</span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <LangSwitch />
            <div className="hidden text-right leading-tight sm:block">
              <div className="text-sm font-bold">{user.name}</div>
              <div className="text-xs opacity-70">{translate(lang, ROLE[user.role])}</div>
            </div>
            <form action={logout}>
              <button className="rounded-xl border border-white/30 px-3 py-2 text-sm font-bold hover:bg-white/10">{translate(lang, "signOut")}</button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-4 sm:px-4 sm:py-6">{children}</main>
    </LangProvider>
  );
}
