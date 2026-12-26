import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { getSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/dates";
import { packingList } from "@/lib/services/delivery";
import { whereLabel } from "@/lib/stockQuery";
import { PageHead } from "@/components/ui";
import { IconTruck } from "@/components/icons";
import { DeliveryDesk } from "@/components/DeliveryForms";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  await requireUser();
  const { lang, t } = await getT();
  const { no } = await params;
  const d = await packingList(decodeURIComponent(no));
  if (!d) notFound();
  const s = await getSettings();
  const state = d.status === "OPEN" ? t("Getting ready") : d.status === "DISPATCHED" ? t("Dispatched on {date}", { date: fmtDate(d.dispatchedAt!, lang) }) : t("Cancelled");
  return (
    <div className="space-y-3">
      <PageHead icon={<IconTruck />} title={`${t("Delivery")} ${d.deliveryNo}`} sub={[state, d.customer ? `${d.customer.customerNo} · ${d.customer.name}` : null, d.invoiceNo ? `${t("Invoice")} ${d.invoiceNo}` : null].filter(Boolean).join(" · ")} tone="bg-send" lang={lang}>
        <Link href="/dispatch" className="btn btn-sm">{t("All deliveries")}</Link>
      </PageHead>
      <DeliveryDesk
        no={d.deliveryNo} open={d.status === "OPEN"} dispatchTypes={s.dispatchTypes}
        header={{ invoiceNo: d.invoiceNo ?? "", dispatchType: d.dispatchType ?? "", customer: d.customer ? { id: d.customer.id, label: `${d.customer.customerNo} · ${d.customer.name}${d.customer.phone ? ` · ${d.customer.phone}` : ""}` } : null }}
        lines={d.items.map((i) => ({ code: i.code, rollNo: i.rollNo, kind: i.kind, category: i.category, leftCm: i.leftCm, where: whereLabel({ status: i.status, destination: null, rack: i.rack }, s) }))}
      />
    </div>
  );
}
