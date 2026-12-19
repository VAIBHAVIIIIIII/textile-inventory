import { prisma } from "@/lib/db";
import { PinLogin } from "@/components/PinLogin";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const users = await prisma.user.findMany({ where: { active: true }, select: { id: true, name: true, role: true }, orderBy: [{ role: "asc" }, { name: "asc" }] });
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/";
  return (
    <main className="min-h-screen bg-ink px-4 py-8 text-white">
      <div className="mx-auto max-w-2xl">
        <div className="text-3xl font-extrabold">RollCall</div>
        <div className="text-lg opacity-80">{process.env.SHOP_NAME || "Godown"} · roll tracking</div>
        <PinLogin users={users} next={next} demo={process.env.DEMO_MODE !== "0"} />
      </div>
    </main>
  );
}
