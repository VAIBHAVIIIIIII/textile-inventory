"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createInwardAction, readPackingListAction, type PackingPreview } from "@/app/actions/inward";
import { mtr, toCm } from "@/lib/meters";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { useT } from "../lang";
import { IconInward, IconScan, IconX } from "../icons";

type Row = { materialNo: string; rollNo: string; batchNo: string; millBarcode: string; category: string; count: string; construction: string; finish: string; remark: string; meters: string };
const blank = (prev?: Row): Row => ({
  materialNo: prev?.materialNo ?? "", rollNo: "", batchNo: prev?.batchNo ?? "", millBarcode: "",
  category: prev?.category ?? "", count: prev?.count ?? "", construction: prev?.construction ?? "", finish: prev?.finish ?? "", remark: "", meters: "",
});

/**
 * New delivery. One row per roll; a new row copies the material, category and count of the
 * row above, since a delivery usually has many rolls of the same cloth. The mill's numbers
 * are saved apart (owner only) and never printed on our label.
 */
export function InwardForm({ merchants, categories, trimCm, trimSuiting, today }: { merchants: { id: number; name: string }[]; categories: string[]; trimCm: number; trimSuiting: boolean; today: string }) {
  const { t, tx } = useT();
  const router = useRouter();
  const [kind, setKind] = useState<"ROLL" | "SUITING">("ROLL");
  const [merchantId, setMerchantId] = useState<string>("");
  const [merchantName, setMerchantName] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState<Row[]>([blank()]);
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<PackingPreview | null>(null);
  const [millScan, setMillScan] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const trim = kind === "ROLL" || trimSuiting ? trimCm : 0;
  const set = (i: number, k: keyof Row, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const totalMill = rows.reduce((a, r) => a + (toCm(r.meters) ?? 0), 0);
  const filled = rows.filter((r) => toCm(r.meters));

  const importFile = async (f: File) => {
    setBusy(true);
    const fd = new FormData();
    fd.set("file", f);
    const r = await readPackingListAction(fd);
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!r.ok) { setBanner({ kind: "error", text: r.error }); beep("error"); return; }
    if (!r.docs.length) { setBanner({ kind: "error", text: r.warnings[0] ? tx(r.warnings[0]) : t("No rolls found in this file") }); beep("error"); return; }
    if (r.docs.length === 1) applyDoc(r.docs[0]);
    else setPreview(r);
  };

  const applyDoc = (d: PackingPreview["docs"][number]) => {
    setPreview(null);
    if (d.merchantId) { setMerchantId(String(d.merchantId)); setMerchantName(""); }
    else { setMerchantId("new"); setMerchantName(d.merchantName ?? ""); }
    setInvoiceNo(d.invoiceNo);
    if (d.date) setDate(d.date);
    setRows(d.rows.map((x) => ({ ...blank(), materialNo: x.materialNo, rollNo: x.rollNo, batchNo: x.batchNo, meters: x.meters, remark: x.remark })));
    setBanner({ kind: d.warnings.length ? "warn" : "ok", text: t("{n} rolls read from bill {bill}", { n: d.rows.length, bill: d.invoiceNo }), sub: d.warnings.length ? d.warnings.map(tx).join(". ") : t("Now choose the category for each roll") });
    beep(d.warnings.length ? "warn" : "ok");
  };

  const addFromMillScan = (code: string) => {
    const c = code.trim();
    if (!c) return;
    setMillScan("");
    setRows((r) => {
      const last = r[r.length - 1];
      if (last && !last.millBarcode && !last.rollNo && !last.meters) return r.map((x, j) => (j === r.length - 1 ? { ...x, millBarcode: c } : x));
      return [...r, { ...blank(last), millBarcode: c }];
    });
    beep("ok");
  };

  const save = async () => {
    setBusy(true);
    const r = await createInwardAction({
      merchantId: merchantId && merchantId !== "new" ? Number(merchantId) : null,
      merchantName: merchantId === "new" ? merchantName : null,
      invoiceNo, inwardDate: date, kind,
      rows: filled.map((x) => ({
        materialNo: x.materialNo, rollNo: x.rollNo, batchNo: x.batchNo, millBarcode: x.millBarcode, category: x.category,
        count: x.count ? Number(x.count) : null, construction: x.construction, finish: x.finish, remark: x.remark, millCm: toCm(x.meters)!,
      })),
    });
    setBusy(false);
    if (!r.ok) { setBanner({ kind: "error", text: r.error }); beep("error"); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    beep("ok");
    router.push(`/inward/${r.inwardId}?new=1`);
  };

  const missingCat = filled.some((r) => !r.category);
  const ready = (merchantId && (merchantId !== "new" || merchantName.trim())) && invoiceNo.trim() && filled.length > 0 && !missingCat && !busy;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-3xl bg-inw px-4 py-3 text-white">
        <IconInward className="h-10 w-10" />
        <div><h1>{t("inward")}</h1><div className="text-base font-semibold opacity-90">{t("inwardSub")}</div></div>
      </div>
      <Banner state={banner} onClose={() => setBanner(null)} />

      <section className="card card-pad space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setKind("ROLL")} className={`choice ${kind === "ROLL" ? "choice-on" : ""}`}>{t("k_ROLL")}<span className="text-sm font-semibold opacity-75">{t("Shirting and others · {m} trim", { m: mtr(trimCm) })}</span></button>
          <button onClick={() => setKind("SUITING")} className={`choice ${kind === "SUITING" ? "choice-on" : ""}`}>{t("k_SUITING")}<span className="text-sm font-semibold opacity-75">{trimSuiting ? t("Book fold · {m} trim", { m: mtr(trimCm) }) : t("Book fold · no trim")}</span></button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="label">{t("Merchant *")}</span>
            <select value={merchantId} onChange={(e) => setMerchantId(e.target.value)} className="input">
              <option value="">{t("Choose…")}</option>
              {merchants.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              <option value="new">{t("+ New merchant")}</option>
            </select>
            {merchantId === "new" && <input value={merchantName} onChange={(e) => setMerchantName(e.target.value)} placeholder={t("Merchant name")} className="input mt-2" />}
          </label>
          <label className="block"><span className="label">{t("Invoice no. *")}</span><input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="input" /></label>
          <label className="block"><span className="label">{t("Inward date")}</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
          <span className="font-bold">{t("Have the mill's packing list file?")}</span>
          <label className="btn cursor-pointer">
            {t("Import XLS / CSV")}
            <input ref={fileRef} type="file" accept=".xls,.xlsx,.csv,.txt" className="sr-only" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
          </label>
        </div>
        {preview && (
          <div className="rounded-2xl border-2 border-inw p-3">
            <div className="mb-2 font-bold">{t("This file has {n} bills. Which one is this delivery?", { n: preview.docs.length })}</div>
            <div className="grid gap-2">
              {preview.docs.map((d) => (
                <button key={d.invoiceNo} onClick={() => applyDoc(d)} className="btn justify-start">
                  {t("Bill {bill} · {n} rolls", { bill: d.invoiceNo, n: d.rows.length })} · {d.merchantName ?? t("merchant not found")}{d.date ? ` · ${d.date}` : ""}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="card card-pad space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2>{t("Rolls in this delivery: {n}", { n: filled.length })}</h2>
          <div className="text-lg">{t("Mill meters {a} · usable {b}", { a: mtr(totalMill), b: mtr(Math.max(0, totalMill - trim * filled.length)) })}</div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); addFromMillScan(millScan); }} className="flex items-center gap-2 rounded-2xl bg-inw/10 p-2">
          <IconScan className="h-7 w-7 shrink-0 text-inw" />
          <input value={millScan} onChange={(e) => setMillScan(e.target.value)} placeholder={t("Scan the mill's barcode to add a roll (optional)")} className="input input-sm" />
        </form>

        <div className="space-y-3">
          {rows.map((r, i) => {
            const cm = toCm(r.meters);
            return (
              <div key={i} className="rounded-2xl border-2 border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-lg font-extrabold">{t("Roll {n}", { n: i + 1 })}{r.millBarcode && <span className="ml-2 text-sm font-semibold text-slate-500">{t("mill barcode {code}", { code: r.millBarcode })}</span>}</span>
                  {rows.length > 1 && <button onClick={() => setRows((x) => x.filter((_, j) => j !== i))} className="btn btn-sm"><IconX className="h-5 w-5" /> {t("Remove")}</button>}
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  <F label={t("Material no.")} v={r.materialNo} on={(v) => set(i, "materialNo", v)} />
                  <F label={t("Mill roll no.")} v={r.rollNo} on={(v) => set(i, "rollNo", v)} />
                  <F label={t("Batch / lot no.")} v={r.batchNo} on={(v) => set(i, "batchNo", v)} />
                  <label className="block">
                    <span className="label">{t("category")} *</span>
                    <select value={r.category} onChange={(e) => set(i, "category", e.target.value)} className={`input input-sm ${!r.category && cm ? "border-ret" : ""}`}>
                      <option value="">—</option>
                      {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <F label={t("count")} v={r.count} on={(v) => set(i, "count", v.replace(/\D/g, ""))} num />
                  <label className="block">
                    <span className="label">{t("Mill meters *")}</span>
                    <input value={r.meters} onChange={(e) => set(i, "meters", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className="input input-sm text-right font-bold" />
                    {cm ? <span className="mt-1 block text-sm font-bold text-emerald-700">→ {t("{m} usable", { m: mtr(cm - trim) })}</span> : null}
                  </label>
                  <F label={t("Construction")} v={r.construction} on={(v) => set(i, "construction", v)} />
                  <F label={t("Finish")} v={r.finish} on={(v) => set(i, "finish", v)} />
                  <div className="col-span-2"><F label={t("Remark")} v={r.remark} on={(v) => set(i, "remark", v)} /></div>
                </div>
              </div>
            );
          })}
        </div>
        <button onClick={() => setRows((r) => [...r, blank(r[r.length - 1])])} className="btn btn-lg w-full border-dashed">{t("+ Add another roll")}</button>
      </section>

      <div className="sticky bottom-2 z-10">
        <button onClick={save} disabled={!ready} className="btn btn-lg btn-go w-full text-2xl shadow-lg">
          ✓ {t(filled.length === 1 ? "Save {n} roll and make labels" : "Save {n} rolls and make labels", { n: filled.length })}
        </button>
        {missingCat && <div className="mt-1 rounded-xl bg-white p-2 text-center font-bold text-ret">{t("Choose a category for every roll")}</div>}
      </div>
    </div>
  );
}

function F({ label, v, on, num }: { label: string; v: string; on: (v: string) => void; num?: boolean }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      <input value={v} onChange={(e) => on(e.target.value)} inputMode={num ? "numeric" : undefined} className="input input-sm" />
    </label>
  );
}
