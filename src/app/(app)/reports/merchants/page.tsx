import { requireSupervisor } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { mtr } from "@/lib/meters";
import { merchantReport } from "@/lib/reports";
import { PageHead } from "@/components/ui";
import { IconAlert } from "@/components/icons";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Merchant meter check") };
}
export const dynamic = "force-dynamic";

/** Her ask (Dec 26): which merchant's written meters are often wrong, from every re-measure. */
export default async function Page() {
  await requireSupervisor();
  const { lang, t } = await getT();
  const rows = await merchantReport();
  return (
    <div className="space-y-3">
      <PageHead icon={<IconAlert />} title={t("Merchant meter check")} sub={t("Rolls re-measured after they came in, by merchant")} tone="bg-ret" lang={lang} />
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>{t("Merchant")}</th><th className="num">{t("Rolls")}</th><th className="num">{t("Rolls corrected")}</th><th className="num">{t("Share wrong")}</th><th className="num">{t("Found short")}</th><th className="num">{t("Found more")}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-semibold">{r.name}</td>
                <td className="num">{r.rolls}</td>
                <td className="num">{r.wrongRolls}</td>
                <td className="num"><span className={`pill ${r.share >= 0.2 ? "bg-rose-100 text-rose-900" : r.share > 0 ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-900"}`}>{Math.round(r.share * 100)}%</span></td>
                <td className="num text-ret">{r.shortCm ? `−${mtr(r.shortCm)}` : "—"}</td>
                <td className="num text-emerald-700">{r.overCm ? `+${mtr(r.overCm)}` : "—"}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} className="p-6 text-center text-slate-500">{t("No rolls yet.")}</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">{t("A correction is made on a roll's or piece's page after re-measuring. It is counted against the merchant who sent that roll.")}</p>
    </div>
  );
}
