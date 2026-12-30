import { prisma } from "@/lib/db";
import { getT } from "@/lib/lang";
import { LangProvider } from "@/components/lang";
import { SilkRoll } from "@/components/SilkRoll";
import { PinLogin } from "@/components/PinLogin";
import { IconRoll, IconScan, IconTree, IconCalendar } from "@/components/icons";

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
  const shop = process.env.SHOP_NAME || t("Godown");
  const points = [
    { Icon: IconScan, text: t("Scan the rack, then the roll. No typing.") },
    { Icon: IconTree, text: t("Every cut piece gets its own code and label.") },
    { Icon: IconCalendar, text: t("The owner sees the whole day at a glance.") },
  ];
  return (
    <LangProvider lang={lang}>
      <main className="login-shell grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="login-editorial relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
          <div className="relative flex items-center gap-3">
            <span className="rollcall-mark flex h-11 w-11 items-center justify-center rounded-2xl"><IconRoll className="h-6 w-6" /></span>
            <span className="leading-tight">
              <span className="brand-word block text-xl font-bold tracking-tight">RollCall</span>
              <span className="block text-sm text-slate-400">{shop}</span>
            </span>
          </div>
          <SilkRoll />
          <div className="login-editorial-copy relative max-w-md">
            <h1 className="text-4xl leading-[1.1] font-bold tracking-tight xl:text-5xl">{t("Every roll, from the mill to the customer.")}</h1>
            <ul className="mt-8 space-y-4">
              {points.map(({ Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-[0.9375rem] text-slate-300">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15"><Icon className="h-5 w-5" /></span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
          <div className="login-footnote relative text-sm text-slate-400">{t("roll tracking")}</div>
        </section>

        <section className="login-access flex flex-col bg-paper px-5 py-8 sm:px-10 lg:justify-center lg:px-16">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="rollcall-mark flex h-10 w-10 items-center justify-center rounded-xl text-white"><IconRoll className="h-5 w-5" /></span>
            <span className="leading-tight">
              <span className="block text-lg font-bold tracking-tight">RollCall</span>
              <span className="block text-sm text-slate-500">{shop}</span>
            </span>
          </div>
          <div className="login-mobile-feed lg:hidden"><SilkRoll /></div>
          <div className="login-access-card mx-auto w-full max-w-lg">
            <PinLogin users={users} next={next} demo={process.env.DEMO_MODE !== "0"} />
          </div>
        </section>
      </main>
    </LangProvider>
  );
}
