import { prisma } from "@/lib/db";
import { getT } from "@/lib/lang";
import { LangProvider } from "@/components/lang";
import { LangSwitch } from "@/components/LangSwitch";
import { PinLogin } from "@/components/PinLogin";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Sign in") };
}
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const { lang, t } = await getT();
  const users = await prisma.user.findMany({ where: { active: true }, select: { id: true, name: true, role: true }, orderBy: [{ role: "asc" }, { name: "asc" }] });
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/";
  return (
    <LangProvider lang={lang}>
      <main className="min-h-screen bg-ink px-4 py-8 text-white">
        <div className="mx-auto max-w-2xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-3xl font-extrabold">RollCall</div>
              <div className="text-lg opacity-80">{process.env.SHOP_NAME || t("Godown")} · {t("roll tracking")}</div>
            </div>
            <LangSwitch big />
          </div>
          <PinLogin users={users} next={next} demo={process.env.DEMO_MODE !== "0"} />
        </div>
      </main>
    </LangProvider>
  );
}
