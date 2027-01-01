import { notFound } from "next/navigation";
import { requireUser, isOwner } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { fmtDate } from "@/lib/dates";
import { mtr } from "@/lib/meters";
import { packingList } from "@/lib/services/delivery";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";

/** The packing list to print or save as PDF: unique no., roll no., meters and category. */
export default async function Page({ params }: { params: Promise<{ no: string }> }) {
  const owner = isOwner(await requireUser());
  const { lang, t } = await getT();
  const { no } = await params;
  const d = await packingList(decodeURIComponent(no));
  if (!d) notFound();
  const total = d.items.reduce((a, i) => a + i.leftCm, 0);
  return (
    <div className="mx-auto max-w-3xl space-y-3 bg-white p-4 text-sm">
      <div className="no-print flex justify-end"><PrintButton /></div>
      <h1 className="text-xl font-bold">{t("Packing list")} · {d.deliveryNo}</h1>
      <div className="grid grid-cols-2 gap-1">
        <div>{t("Customer")}: <b>{d.customer ? `${d.customer.name} (${d.customer.customerNo})` : "—"}</b></div>
        {owner && <div>{t("Phone")}: {d.customer?.phone ?? "—"}</div>}
        <div>{t("Date")}: {fmtDate(d.dispatchedAt ?? d.createdAt, lang)}</div>
        <div>{t("Dispatch type")}: {d.dispatchType ? t(d.dispatchType) : "—"}</div>
      </div>
      <table className="w-full border-collapse">
        <thead><tr className="border-b-2 border-black text-left"><th className="py-1">#</th><th>{t("Unique no")}</th><th>{t("Roll no.")}</th><th className="text-right">{t("Meters")}</th><th className="pl-4">{t("category")}</th></tr></thead>
        <tbody>
          {d.items.map((i, n) => (
            <tr key={i.code} className="border-b border-slate-300"><td className="py-1">{n + 1}</td><td className="font-mono">{i.code}</td><td className="font-mono">{i.rollNo ?? "—"}</td><td className="text-right tabular-nums">{mtr(i.leftCm)}</td><td className="pl-4">{i.category}</td></tr>
          ))}
        </tbody>
        <tfoot><tr className="font-bold"><td colSpan={3} className="py-1">{t("{n} pieces", { n: d.items.length })}</td><td className="text-right">{mtr(total)}</td><td /></tr></tfoot>
      </table>
      {d.notes.length > 0 && (
        <div className="space-y-0.5">
          <div className="font-bold">{t("Comments")}</div>
          {d.notes.map((n, i) => <div key={i}>{n.text} <span className="text-slate-500">({n.user.name})</span></div>)}
        </div>
      )}
    </div>
  );
}
