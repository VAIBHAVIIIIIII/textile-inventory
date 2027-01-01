import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, isOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { packingList } from "@/lib/services/delivery";
import { whereLabel } from "@/lib/stockQuery";
import { PageHead } from "@/components/ui";
import { IconTruck } from "@/components/icons";
import { DeliveryDesk } from "@/components/DeliveryForms";
import { Step } from "@/components/ProgressStep";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const user = await requireUser();
  const owner = isOwner(user);
  const { lang, t } = await getT();
  const { no } = await params;
  const d = await packingList(decodeURIComponent(no));
  if (!d) notFound();
  const s = await getSettings();
  const state = d.status === "OPEN" ? t("Getting ready") : d.status === "DISPATCHED" ? t("Delivery made on {date}", { date: fmtDate(d.dispatchedAt!, lang) }) : t("Cancelled");
  return (
    <div className="space-y-3">
      <PageHead icon={<IconTruck />} title={d.customer?.name ?? `${t("Delivery")} ${d.deliveryNo}`} sub={[`${t("Delivery")} ${d.deliveryNo}`, d.customer?.customerNo].filter(Boolean).join(" · ")} tone="bg-send" lang={lang}>
        <Link href="/dispatch" className="btn btn-sm">{t("All deliveries")}</Link>
      </PageHead>
      <section className="delivery-progress card card-pad">
        <h2 className="delivery-state">{state}</h2>
        {d.status !== "CANCELLED" && <div className="flow-stepper grid grid-cols-2 gap-2">
          <Step n={1} title={t("Getting ready")} done={d.status === "DISPATCHED"} active={d.status === "OPEN"} value={null} />
          <Step n={2} title={t("Delivery made")} done={d.status === "DISPATCHED"} active={false} value={d.dispatchedAt ? fmtDate(d.dispatchedAt, lang) : null} />
        </div>}
      </section>
      <DeliveryDesk
        no={d.deliveryNo} open={d.status === "OPEN"} dispatchTypes={s.dispatchTypes}
        owner={owner}
        notes={d.notes.map((n) => ({ text: n.text, by: n.user.name, at: fmtDateTime(n.at, lang) }))}
        header={{ dispatchType: d.dispatchType ?? "", customer: d.customer ? { id: d.customer.id, label: `${d.customer.name} · ${d.customer.customerNo}${owner && d.customer.phone ? ` · ${d.customer.phone}` : ""}` } : null }}
        lines={d.items.map((i) => ({ code: i.code, rollNo: i.rollNo, kind: i.kind, category: i.category, leftCm: i.leftCm, where: whereLabel({ status: i.status, destination: null, rack: i.rack }, s) }))}
      />
    </div>
  );
}
