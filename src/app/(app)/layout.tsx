import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { shop } from "@/lib/config";
import { Sidebar } from "@/components/Sidebar";
import { logout } from "../actions/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const [toInspect, openQueries] = await Promise.all([
    prisma.return.count({ where: { status: "TO_INSPECT" } }),
    prisma.query.count({ where: { status: { not: "CLOSED" } } }),
  ]);
  const items = [
    { href: "/", label: "Dashboard", icon: "◎" },
    { href: "/articles", label: "Articles", icon: "▦" },
    { href: "/racks", label: "Racks", icon: "▤" },
    { href: "/rolls", label: "Rolls", icon: "◍" },
    { href: "/sales", label: "Sales", icon: "↗" },
    { href: "/purchases", label: "Purchases", icon: "↙" },
    { href: "/parties", label: "Customers & suppliers", icon: "☺" },
    { href: "/channels", label: "Marketplace orders", icon: "⇄" },
    { href: "/returns", label: "Returns", icon: "↺", badge: toInspect },
    { href: "/queries", label: "Customer queries", icon: "✉", badge: openQueries },
    ...(user.role === "OWNER"
      ? [{ href: "/money", label: "Money", icon: "₹" }, { href: "/reports", label: "Reports", icon: "▥" }, { href: "/users", label: "Users", icon: "⚙" }]
      : []),
  ];
  return (
    <div className="min-h-screen">
      <Sidebar items={items} user={user} shopName={shop.name} logout={logout} />
      <main className="lg:pl-64">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}
