import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, isOwner, isSupervisor } from "@/lib/auth";
import { getT } from "@/lib/lang";
import { kundli, type KundliNode } from "@/lib/services/tracking";
import { fmtDate, fmtDateTime } from "@/lib/dates";
import { mtr } from "@/lib/meters";
import { getSettings } from "@/lib/settings";
import type { Lang } from "@/lib/i18n";
import { translate } from "@/lib/i18n";
import { EVENT_WORD } from "@/lib/eventWords";
import { ItemFixes } from "@/components/ItemFixes";
import { IconAlert, IconPrinter, IconScan, IconChevron } from "@/components/icons";
import { ItemThumbnail } from "@/components/ItemThumbnail";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("Kundli") };
}
export const dynamic = "force-dynamic";


export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const user = await requireUser();
  const { lang, t, tx } = await getT();
  const { code } = await params;
  const owner = isOwner(user);
  const k = await kundli(decodeURIComponent(code), owner);
  if (!k) notFound();
  const s = await getSettings();
  const { item, tree, events, meterCheck: mc } = k;
  const destLabel = (key: string | null) => (key ? t(s.destinations.find((d) => d.key === key)?.label ?? key) : null);
  const mill = k.millRef as { materialNo: string | null; rollNo: string | null; batchNo: string | null; millBarcode: string | null } | null;

  return (
    <div className="space-y-5">
      <div className="item-overview card card-pad">
        <div className="flex flex-wrap items-center gap-3">
          <ItemThumbnail kind={item.kind} className="item-thumbnail-lg" />
          <div className="min-w-0">
            <h1 className={`item-title ${item.status === "DAMAGED" ? "text-ret" : ""}`}>{t(`st_${item.status}`)}</h1>
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold">{t(`k_${item.kind}`)}{item.rollNo ? ` · ${t("Roll no.")} ${item.rollNo}` : ""}</span>
              <span className="code text-slate-500">{item.code}</span>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Link href={`/scan?code=${item.code}`} className="btn btn-primary"><IconScan className="h-5 w-5" /> {t("What next?")}</Link>
            <Link href={`/labels/print?codes=${item.code}`} className="btn"><IconPrinter className="h-5 w-5" /> {t("printLabel")}</Link>
          </div>
        </div>
        {k.ancestors.length > 0 && (
          <div className="mt-2 text-lg">{t("Made from")} {k.ancestors.map((a, i) => <span key={a}>{i > 0 && " → "}<Link className="code text-brand" href={`/item/${a}`}>{a}</Link></span>)}</div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Big label={t("metersLeft")} value={mtr(item.leftCm)} sub={t("of {m} usable", { m: mtr(item.usableCm) })} />
          {item.status === "AT_VADGAON" ? (
            <Big label={t("Where")} value={destLabel(item.destination ?? "vadgaon") ?? "—"} sub={t("Warehouse, no locations inside")} />
          ) : (
            <Big label={item.status === "SENT" ? t("Sent to") : t("rack")} value={item.status === "SENT" ? destLabel(item.destination) ?? "—" : item.rack?.code ?? "—"} sub={item.status === "SENT" ? [item.platform ? t(item.platform) : null, item.destRef].filter(Boolean).join(" · ") || undefined : item.rack ? item.rack.name ? t(item.rack.name) : item.rack.godown === "VADGAON" ? t("Vadgaon") : t("Main godown") : undefined} mono={item.status !== "SENT"} />
          )}
          <Big label={t("category")} value={item.category} sub={item.count !== null ? t("Count {n}", { n: item.count }) : undefined} />
          <Big label={t("Pieces made")} value={String(k.children.length)} sub={t(k.labels === 1 ? "{n} label printed" : "{n} labels printed", { n: k.labels })} />
        </div>
      </div>

      {mc.gapCm !== 0 && (
        <div className="flex items-center gap-3 rounded-2xl bg-rose-600 p-4 text-lg font-bold text-white">
          <IconAlert className="h-8 w-8" /> {t(mc.gapCm > 0 ? "Meters don't add up: {m} missing. Check with the owner." : "Meters don't add up: {m} too many. Check with the owner.", { m: mtr(Math.abs(mc.gapCm)) })}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card card-pad">
          <h2 className="mb-3">{t("Birth details")}</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5">
            <Row k={t("Roll no.")} v={item.rollNo ?? "—"} />
            {item.parentId && <Row k={t("Piece made")} v={fmtDate(item.createdAt, lang)} />}
            <Row k={item.parentId ? t("Roll came in") : t("Came in")} v={k.inward ? fmtDate(k.inward.inwardDate, lang) : fmtDate(item.createdAt, lang)} />
            <Row k={t("Merchant")} v={k.inward?.merchant.name ?? "—"} />
            <Row k={t("Invoice no.")} v={k.inward?.invoiceNo ?? "—"} />
            <Row k={t("Construction")} v={item.construction ?? "—"} />
            <Row k={t("Finish")} v={item.finish ?? "—"} />
            <Row k={t("Remark")} v={item.remark ?? "—"} />
            {item.millCm !== null && <Row k={t("Mill meters")} v={t("{a} ({b} trimmed)", { a: mtr(item.millCm), b: mtr(item.trimCm) })} />}
            <Row k={t("Entered by")} v={item.createdBy.name} />
          </dl>
          {owner && (
            <div className="mt-4 rounded-2xl bg-amber-50 p-3 ring-2 ring-amber-300">
              <div className="mb-1 text-sm font-bold text-amber-900">{t("🔒 Mill numbers · owner and partners only")}</div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono">
                <Row k={t("Material no.")} v={mill?.materialNo ?? "—"} />
                <Row k={t("Mill roll no.")} v={mill?.rollNo ?? "—"} />
                <Row k={t("Batch / lot no.")} v={mill?.batchNo ?? "—"} />
                <Row k={t("Mill barcode")} v={mill?.millBarcode ?? "—"} />
              </dl>
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h2 className="mb-3">{t("Family tree")}</h2>
          {tree ? <Tree node={tree} current={item.code} lang={lang} destLabel={destLabel} /> : <p>—</p>}
          <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-base ring-1 ring-slate-200">
            <div className="font-bold">{t("Meter check for {code}", { code: item.code })}</div>
            <div className="mt-1 tabular-nums">
              {t("{a} usable = {b} left + {c} in pieces", { a: mtr(mc.usableCm), b: mtr(mc.leftCm), c: mtr(mc.inChildrenCm) })}{mc.lossCm ? ` + ${t("{m} found short", { m: mtr(mc.lossCm) })}` : ""}
              {" "}{mc.gapCm === 0 ? <b className="text-emerald-700">{t("✓ adds up")}</b> : <b className="text-ret">✕ {t("off by {m}", { m: mtr(mc.gapCm) })}</b>}
            </div>
          </div>
        </section>
      </div>

      <section className="card overflow-x-auto">
        <h2 className="px-4 pt-4">{t("History (newest first)")}</h2>
        <table className="tbl mt-2">
          <thead><tr><th>{t("When")}</th><th>{t("What")}</th><th>{t("Details")}</th><th>{t("Who")}</th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className={e.warning ? "[&>td]:bg-rose-50/70" : ""}>
                <td className="whitespace-nowrap text-sm">{fmtDateTime(e.at, lang)}</td>
                <td><span className={`pill ${EVENT_WORD[e.type].tone}`}>{e.warning && "⚠ "}{t(EVENT_WORD[e.type].text)}</span></td>
                <td className="text-base">
                  {[
                    e.cm !== null && e.type !== "INWARD" ? mtr(e.cm) : e.type === "INWARD" && e.cm !== null ? t("{m} usable", { m: mtr(e.cm) }) : null,
                    e.fromRack && e.type !== "RACK_MISMATCH" ? t("from {rack}", { rack: e.fromRack.code }) : null,
                    e.toRack && e.type !== "RACK_MISMATCH" ? t("to {rack}", { rack: e.toRack.code }) : null,
                    e.destination ? t("to {rack}", { rack: destLabel(e.destination) }) : null,
                    tx(e.reference),
                    tx(e.note),
                  ].filter(Boolean).join(" · ")}
                  {e.childCode && <> {t("· made")} <Link href={`/item/${e.childCode}`} className="code text-brand">{e.childCode}</Link></>}
                </td>
                <td className="whitespace-nowrap">{e.user.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {isSupervisor(user) && <ItemFixes code={item.code} status={item.status} owner={owner} />}
    </div>
  );
}

function Big({ label, value, sub, mono }: { label: string; value: string; sub?: string; mono?: boolean }) {
  return (
    <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-inset ring-slate-200/70">
      <div className="text-[0.8125rem] font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-xl sm:text-2xl font-bold tracking-tight ${mono ? "font-mono" : ""}`}>{value}</div>
      {sub && <div className="mt-0.5 text-sm text-slate-500">{sub}</div>}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <><dt className="text-[0.9375rem] text-slate-500">{k}</dt><dd className="text-[0.9375rem] font-medium">{v}</dd></>;
}

function Tree({ node, current, lang, destLabel }: { node: KundliNode; current: string; lang: Lang; destLabel: (k: string | null) => string | null }) {
  const here = node.code === current;
  const where = node.status === "SENT" ? `→ ${destLabel(node.destination)}` : node.status === "AT_VADGAON" ? destLabel(node.destination ?? "vadgaon") : node.rack ? node.rack : null;
  return (
    <div>
      <Link href={`/item/${node.code}`} className={`lineage-row flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl px-3 py-2 ${here ? "bg-slate-100" : "hover:bg-slate-100"}`}>
        <ItemThumbnail kind={node.kind} />
        <span className="min-w-0"><span className="block text-sm font-bold">{translate(lang, `k_${node.kind}`)}</span><span className="code block text-xs text-slate-500">{node.code}</span></span>
        <span className="font-bold tabular-nums">{mtr(node.leftCm)}{node.children.length ? ` ${translate(lang, "left of {m}", { m: mtr(node.usableCm) })}` : ""}</span>
        <span className="text-sm">{translate(lang, `st_${node.status}`)}{where ? ` · ${where}` : ""}</span><IconChevron className="ml-auto h-4 w-4 shrink-0 text-slate-400" />
      </Link>
      {node.children.length > 0 && (
        <div className="ml-5 border-l-2 border-slate-300 pl-3">
          {node.children.map((c) => <Tree key={c.code} node={c} current={current} lang={lang} destLabel={destLabel} />)}
        </div>
      )}
    </div>
  );
}
