import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireSupervisor } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { fmtDateTime } from "@/lib/dates";
import { Code, PageHead } from "@/components/ui";
import { ReprintScan } from "@/components/ReprintScan";
import { IconTag } from "@/components/icons";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Labels") };
}
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireSupervisor();
  const { lang, t } = await getT();
  const recent = await prisma.label.findMany({
    orderBy: { printedAt: "desc" }, take: 60,
    include: { item: { select: { code: true } }, rack: { select: { code: true } }, user: { select: { name: true } } },
  });
  return (
    <div className="space-y-4">
      <PageHead icon={<IconTag className="h-8 w-8" />} k="labels" tone="bg-slate-700" lang={lang}>
        <Link href="/racks" className="btn border-white bg-white text-slate-800">{t("Rack labels")}</Link>
      </PageHead>
      <ReprintScan />
      <section className="card overflow-x-auto">
        <h2 className="px-4 pt-4">{t("Labels printed lately")}</h2>
        <table className="tbl mt-2">
          <thead><tr><th>{t("When")}</th><th>{t("Code")}</th><th>{t("Type")}</th><th>{t("By")}</th></tr></thead>
          <tbody>
            {recent.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap">{fmtDateTime(l.printedAt, lang)}</td>
                <td className="text-lg">{l.item ? <Code code={l.item.code} /> : <span className="code">{l.rack?.code}</span>}</td>
                <td>{l.reprint ? <span className="pill bg-amber-100 text-amber-900">{t("Reprint")}</span> : <span className="pill bg-slate-100 text-slate-700">{t("First label")}</span>}</td>
                <td>{l.user.name}</td>
              </tr>
            ))}
            {!recent.length && <tr><td colSpan={4} className="p-6 text-center text-slate-500">{t("No labels printed yet.")}</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
