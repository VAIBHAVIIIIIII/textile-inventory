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
import { KindPill, StatusPill } from "@/components/ui";
import { ItemFixes } from "@/components/ItemFixes";
import { IconAlert, IconPrinter, IconScan, IconTree } from "@/components/icons";

export const metadata = { title: "Kundli" };
export const dynamic = "force-dynamic";


export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const user = await requireUser();
  const { lang, t } = await getT();
  const { code } = await params;
  const owner = isOwner(user);
  const k = await kundli(decodeURIComponent(code), owner);
  if (!k) notFound();
  const s = await getSettings();
  const { item, tree, events, meterCheck: mc } = k;
  const destLabel = (key: string | null) => (key ? s.destinations.find((d) => d.key === key)?.label ?? key : null);
  const mill = k.millRef as { materialNo: string | null; rollNo: string | null; batchNo: string | null; millBarcode: string | null } | null;

  return (
    <div className="space-y-4">
      <div className="card card-pad">
        <div className="flex flex-wrap items-center gap-3">
          <IconTree className="h-9 w-9" />
          <span className="code text-4xl sm:text-5xl">{item.code}</span>
          <KindPill k={item.kind} lang={lang} />
          <StatusPill s={item.status} lang={lang} />
          <div className="ml-auto flex flex-wrap gap-2">
            <Link href={`/scan?code=${item.code}`} className="btn"><IconScan className="h-5 w-5" /> What next?</Link>
            <Link href={`/labels/print?codes=${item.code}`} className="btn"><IconPrinter className="h-5 w-5" /> {t("printLabel")}</Link>
          </div>
        </div>
        {k.ancestors.length > 0 && (
          <div className="mt-2 text-lg">Made from {k.ancestors.map((a, i) => <span key={a}>{i > 0 && " → "}<Link className="code text-put" href={`/item/${a}`}>{a}</Link></span>)}</div>
        )}
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Big label={t("metersLeft")} value={mtr(item.leftCm)} sub={`of ${mtr(item.usableCm)} usable`} />
          {item.status === "AT_VADGAON" ? (
            <Big label="Where" value="Vadgaon godown" sub="No racks there" />
          ) : (
            <Big label={item.status === "SENT" ? "Sent to" : t("rack")} value={item.status === "SENT" ? destLabel(item.destination) ?? "—" : item.rack?.code ?? "—"} sub={item.status === "SENT" ? [item.platform, item.destRef].filter(Boolean).join(" · ") || undefined : item.rack ? item.rack.name ?? (item.rack.godown === "VADGAON" ? "Vadgaon" : "Main godown") : undefined} mono={item.status !== "SENT"} />
          )}
          <Big label={t("category")} value={item.category} sub={item.count !== null ? `Count ${item.count}` : undefined} />
          <Big label="Pieces made" value={String(k.children.length)} sub={`${k.labels} label${k.labels === 1 ? "" : "s"} printed`} />
        </div>
      </div>

      {mc.gapCm !== 0 && (
        <div className="flex items-center gap-3 rounded-2xl bg-rose-600 p-4 text-lg font-bold text-white">
          <IconAlert className="h-8 w-8" /> Meters don&apos;t add up: {mtr(Math.abs(mc.gapCm))} {mc.gapCm > 0 ? "missing" : "too many"}. Check with the owner.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card card-pad">
          <h2 className="mb-3">Birth details</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-lg">
            {item.parentId && <Row k="Piece made" v={fmtDate(item.createdAt)} />}
            <Row k={item.parentId ? "Roll came in" : "Came in"} v={k.inward ? fmtDate(k.inward.inwardDate) : fmtDate(item.createdAt)} />
            <Row k="Merchant" v={k.inward?.merchant.name ?? "—"} />
            <Row k="Invoice no." v={k.inward?.invoiceNo ?? "—"} />
            <Row k="Construction" v={item.construction ?? "—"} />
            <Row k="Finish" v={item.finish ?? "—"} />
            <Row k="Remark" v={item.remark ?? "—"} />
            {item.millCm !== null && <Row k="Mill meters" v={`${mtr(item.millCm)} (${mtr(item.trimCm)} trimmed)`} />}
            <Row k="Entered by" v={item.createdBy.name} />
          </dl>
          {owner && (
            <div className="mt-4 rounded-2xl bg-amber-50 p-3 ring-2 ring-amber-300">
              <div className="mb-1 text-sm font-extrabold text-amber-900">🔒 Mill numbers · owner and partners only</div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono">
                <Row k="Material no." v={mill?.materialNo ?? "—"} />
                <Row k="Mill roll no." v={mill?.rollNo ?? "—"} />
                <Row k="Batch / lot no." v={mill?.batchNo ?? "—"} />
                <Row k="Mill barcode" v={mill?.millBarcode ?? "—"} />
              </dl>
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h2 className="mb-3">Family tree</h2>
          {tree ? <Tree node={tree} current={item.code} lang={lang} destLabel={destLabel} /> : <p>—</p>}
          <div className="mt-4 rounded-2xl bg-slate-50 p-3 text-base ring-1 ring-slate-200">
            <div className="font-extrabold">Meter check for {item.code}</div>
            <div className="mt-1 tabular-nums">
              {mtr(mc.usableCm)} usable = {mtr(mc.leftCm)} left + {mtr(mc.inChildrenCm)} in pieces{mc.lossCm ? ` + ${mtr(mc.lossCm)} found short` : ""}
              {" "}{mc.gapCm === 0 ? <b className="text-emerald-700">✓ adds up</b> : <b className="text-ret">✕ off by {mtr(mc.gapCm)}</b>}
            </div>
          </div>
        </section>
      </div>

      <section className="card overflow-x-auto">
        <h2 className="px-4 pt-4">History (newest first)</h2>
        <table className="tbl mt-2">
          <thead><tr><th>When</th><th>What</th><th>Details</th><th>Who</th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className={e.warning ? "[&>td]:bg-rose-50/70" : ""}>
                <td className="whitespace-nowrap text-sm">{fmtDateTime(e.at)}</td>
                <td><span className={`pill ${EVENT_WORD[e.type].tone}`}>{e.warning && "⚠ "}{EVENT_WORD[e.type].text}</span></td>
                <td className="text-base">
                  {[
                    e.cm !== null && e.type !== "INWARD" ? mtr(e.cm) : e.type === "INWARD" && e.cm !== null ? `${mtr(e.cm)} usable` : null,
                    e.fromRack && e.type !== "RACK_MISMATCH" ? `from ${e.fromRack.code}` : null,
                    e.toRack && e.type !== "RACK_MISMATCH" ? `to ${e.toRack.code}` : null,
                    e.destination ? `to ${destLabel(e.destination)}` : null,
                    e.reference,
                    e.note,
                  ].filter(Boolean).join(" · ")}
                  {e.childCode && <> · made <Link href={`/item/${e.childCode}`} className="code text-put">{e.childCode}</Link></>}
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
    <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
      <div className="text-sm font-bold text-slate-500">{label}</div>
      <div className={`text-2xl font-extrabold sm:text-3xl ${mono ? "font-mono" : ""}`}>{value}</div>
      {sub && <div className="text-sm text-slate-600">{sub}</div>}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <><dt className="font-bold text-slate-500">{k}</dt><dd>{v}</dd></>;
}

function Tree({ node, current, lang, destLabel }: { node: KundliNode; current: string; lang: Lang; destLabel: (k: string | null) => string | null }) {
  const here = node.code === current;
  const where = node.status === "SENT" ? `→ ${destLabel(node.destination)}` : node.rack ? node.rack : null;
  return (
    <div>
      <Link href={`/item/${node.code}`} className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-3 py-2 ${here ? "bg-ink text-white" : "hover:bg-slate-100"}`}>
        <span className="code text-lg">{node.code}</span>
        <span className="text-sm font-bold opacity-80">{translate(lang, `k_${node.kind}`)}</span>
        <span className="font-bold tabular-nums">{mtr(node.leftCm)}{node.children.length ? ` left of ${mtr(node.usableCm)}` : ""}</span>
        <span className="text-sm">{translate(lang, `st_${node.status}`)}{where ? ` · ${where}` : ""}</span>
      </Link>
      {node.children.length > 0 && (
        <div className="ml-5 border-l-2 border-slate-300 pl-3">
          {node.children.map((c) => <Tree key={c.code} node={c} current={current} lang={lang} destLabel={destLabel} />)}
        </div>
      )}
    </div>
  );
}
