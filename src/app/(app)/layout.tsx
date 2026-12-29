import { requireUser, isSupervisor, isOwner } from "@/lib/auth";
import { getLang } from "@/lib/lang";
import { LangProvider } from "@/components/lang";
import { AppShell } from "@/components/AppShell";
import { logout } from "../actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const lang = await getLang();
  return (
    <LangProvider lang={lang}>
      <AppShell name={user.name} role={user.role} sup={isSupervisor(user)} owner={isOwner(user)} shop={process.env.SHOP_NAME || "Warehouse"} logout={logout}>
        {children}
      </AppShell>
    </LangProvider>
  );
}
