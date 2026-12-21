import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { parseScan } from "@/lib/codes";
import { fmtDateTime } from "@/lib/dates";
import { mtr } from "@/lib/meters";
import { EVENT_WORD } from "@/lib/eventWords";
import { Code, KindPill, PageHead, StatusPill, Stat } from "@/components/ui";
import { IconPrinter, IconRackIn, IconRacks } from "@/components/icons";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Rack") };
}
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  await requireUser();
  const { lang, t, tx } = await getT();
  const p = parseScan(decodeURIComponent((await params).code));
  if (p.type !== "rack") notFound();
  const rack = await prisma.rack.findUnique({
    where: { code: p.code },
    include: { items: { orderBy: { code: "asc" } } },
  });
  if (!rack) notFound();
  const events = await prisma.event.findMany({
    where: { OR: [{ fromRackId: rack.id }, { toRackId: rack.id }] }, orderBy: { at: "desc" }, take: 30,
    include: { item: { select: { code: true } }, user: { select: { name: true } } },
  });
  const total = rack.items.reduce((a, i) => a + i.leftCm, 0);
  return (
    <div className="space-y-4">
      <PageHead icon={<IconRacks className="h-8 w-8" />} title={rack.code} tone="bg-ink" lang={lang}>
        <Link href={`/put-away?rack=${rack.code}`} className="btn border-white bg-white text-put"><IconRackIn className="h-5 w-5" /> {t("putAway")}</Link>
        <Link href={`/labels/print?codes=${rack.code}`} className="btn border-white bg-transparent text-white"><IconPrinter className="h-5 w-5" /> {t("Rack label")}</Link>
      </PageHead>
      <div className="grid grid-cols-3 gap-3 sm:max-w-2xl">
        <Stat label={t("Pieces")} value={rack.items.length} />
        <Stat label={t("metersLeft")} value={mtr(total)} />
        <Stat label={rack.name ? t("Spot") : t("Godown")} value={rack.name ? t(rack.name) : rack.godown === "VADGAON" ? t("Vadgaon") : t("Main")} />
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("code")}</th><th>{t("kind")}</th><th>{t("category")}</th><th className="num">{t("count")}</th><th className="num">{t("metersLeft")}</th><th>{t("status")}</th></tr></thead>
          <tbody>
            {rack.items.map((i) => (
              <tr key={i.id}>
                <td className="text-lg"><Code code={i.code} /></td>
                <td><KindPill k={i.kind} lang={lang} /></td>
                <td className="text-lg font-extrabold">{i.category}</td>
                <td className="num">{i.count ?? "—"}</td>
                <td className="num text-lg font-extrabold">{mtr(i.leftCm)}</td>
                <td><StatusPill s={i.status} lang={lang} /></td>
              </tr>
            ))}
            {!rack.items.length && <tr><td colSpan={6} className="p-8 text-center text-lg text-slate-500">{t("This rack is empty.")}</td></tr>}
          </tbody>
        </table>
      </div>
      <section className="card overflow-x-auto">
        <h2 className="px-4 pt-4">{t("Recent activity")}</h2>
        <table className="tbl mt-2">
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className={e.warning ? "[&>td]:bg-rose-50/70" : ""}>
                <td className="whitespace-nowrap text-sm">{fmtDateTime(e.at, lang)}</td>
                <td><span className={`pill ${EVENT_WORD[e.type].tone}`}>{t(EVENT_WORD[e.type].text)}</span></td>
                <td>{e.item && <Code code={e.item.code} />}</td>
                <td>{tx(e.note)}</td>
                <td>{e.user.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
