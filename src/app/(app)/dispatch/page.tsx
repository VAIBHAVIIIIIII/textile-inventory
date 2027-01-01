import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireUser, isOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import type { DispositionExpectation } from "@/lib/services/tracking";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/dates";
import { PageHead } from "@/components/ui";
import { IconTruck, IconChevron } from "@/components/icons";
import { NewDelivery, AddToOpen } from "@/components/DeliveryForms";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Dispatch") };
}
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ add?: string; customer?: string; cut?: string; status?: string; cm?: string; destination?: string }> }) {
  const user = await requireUser();
  const { lang, t } = await getT();
  const sp = await searchParams;
  const cutState = sp.cut === "1";
  const n = Number(sp.cm);
  const validCut = !!sp.add && !!sp.status && ["RECEIVED", "OUT_OF_RACK", "AT_VADGAON", "RETURNED"].includes(sp.status) && Number.isInteger(n) && n > 0;
  const expected: DispositionExpectation | undefined = cutState && validCut ? { status: sp.status as DispositionExpectation["status"], leftCm: n, destination: sp.destination || null } : undefined;
  const addCode = cutState && !validCut ? undefined : sp.add;
  const s = await getSettings();
  const cust = sp.customer ? await prisma.customer.findUnique({ where: { customerNo: sp.customer.toUpperCase() } }) : null;
  const include = { customer: true, _count: { select: { items: true } }, items: { select: { leftCm: true } }, notes: { select: { text: true }, orderBy: { at: "desc" as const }, take: 1 } } as const;
  const [open, recent] = await Promise.all([
    prisma.delivery.findMany({ where: { status: "OPEN", ...(cust ? { customerId: cust.id } : {}) }, include, orderBy: { id: "desc" } }),
    prisma.delivery.findMany({ where: { status: { not: "OPEN" }, ...(cust ? { customerId: cust.id } : {}) }, include, orderBy: { id: "desc" }, take: cust ? 200 : 30 }),
  ]);
  const sum = (d: (typeof open)[number]) => d.items.reduce((a, i) => a + i.leftCm, 0) / 100;
  const Row = ({ d }: { d: (typeof open)[number] }) => (
    <tr>
      <td>{d.customer ? <Link href={`/dispatch?customer=${d.customer.customerNo}`} className="hover:underline"><b className="block">{d.customer.name}</b><span className="code text-xs text-slate-500">{d.customer.customerNo}</span></Link> : <span className="text-slate-400">—</span>}</td>
      <td><Link href={`/dispatch/${d.deliveryNo}`} className="delivery-link code text-brand hover:underline">{d.deliveryNo}<IconChevron className="h-4 w-4 text-slate-400" /></Link></td>
      <td className="max-w-48 truncate text-sm text-slate-600">{d.notes[0]?.text ?? "—"}</td>
      <td className="num">{d._count.items}</td>
      <td className="num">{sum(d).toFixed(1)} m</td>
      <td className="whitespace-nowrap text-xs text-slate-500">{fmtDate(d.dispatchedAt ?? d.createdAt, lang)}</td>
      <td>{d.status === "OPEN" ? (addCode ? <AddToOpen no={d.deliveryNo} code={addCode} expected={expected} /> : <span className="pill bg-slate-100 text-slate-700">{t("Getting ready")}</span>) : d.status === "DISPATCHED" ? <span className="pill bg-slate-100 text-slate-700">{t("Delivery made")}</span> : <span className="pill bg-slate-100 text-slate-600">{t("Cancelled")}</span>}</td>
    </tr>
  );
  const head = <thead><tr><th>{t("Customer")}</th><th>{t("Delivery no.")}</th><th>{t("Last comment")}</th><th className="num">{t("Pieces")}</th><th className="num">{t("Meters")}</th><th>{t("Date")}</th><th /></tr></thead>;

  return (
    <div className="space-y-4">
      <PageHead icon={<IconTruck />} title={t("Dispatch")} sub={cust ? t("Orders of {no} · {name}", { no: cust.customerNo, name: cust.name }) : t("Deliveries to customers, with their packing lists")} tone="bg-send" lang={lang}>
        {cust && <Link href="/dispatch" className="btn btn-sm">{t("All customers")}</Link>}
        <Link href="/sales?ch=dispatch" className="btn btn-sm">{t("Dispatch report")}</Link>
      </PageHead>
      {addCode && <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm ring-1 ring-emerald-200">{t("Choose a delivery for {code}, or start a new one.", { code: addCode })}</div>}
      {cutState && !validCut && <div className="rounded-xl bg-amber-50 px-3 py-2 text-sm ring-1 ring-amber-200">{t("Return to the cut result and refresh its status before dispatching.")}</div>}
      <div className="dispatch-workspace grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        <div className="min-w-0 space-y-4">
          <section>
            <div className="section-title">{t("Getting ready")} · {open.length}</div>
            <div className="card overflow-x-auto"><table className="tbl">{head}<tbody>{open.map((d) => <Row key={d.id} d={d} />)}{!open.length && <tr><td colSpan={7} className="p-5 text-center text-slate-500">{t("No delivery is being got ready.")}</td></tr>}</tbody></table></div>
          </section>
          <section>
            <div className="section-title">{t("Recent")}</div>
            <div className="card overflow-x-auto"><table className="tbl">{head}<tbody>{recent.map((d) => <Row key={d.id} d={d} />)}</tbody></table></div>
          </section>
        </div>
        {(!cutState || validCut) && <NewDelivery owner={isOwner(user)} dispatchTypes={s.dispatchTypes} addCode={addCode} expected={expected} />}
      </div>
    </div>
  );
}
