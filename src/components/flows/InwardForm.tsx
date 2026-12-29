"use client";
import { FlowHead } from "../FlowHead";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createInwardAction, readPackingListAction, type PackingPreview } from "@/app/actions/inward";
import { addCategory } from "@/app/actions/admin";
import { mtr, toCm } from "@/lib/meters";
import { Banner, type BannerState } from "../Banner";
import { beep } from "../feedback";
import { ConnectionNotice, useFloorRequest } from "../ConnectionNotice";
import { useT } from "../lang";
import { IconInward, IconScan, IconX } from "../icons";

type Cloth = "ROLL" | "SUITING";
type Row = {
  cloth: Cloth; ourRollNo: string; materialNo: string; rollNo: string; batchNo: string; millBarcode: string;
  category: string; count: string; construction: string; finish: string; remark: string; meters: string;
};
const blank = (prev?: Row): Row => ({
  cloth: prev?.cloth ?? "ROLL", ourRollNo: "", materialNo: prev?.materialNo ?? "", rollNo: "", batchNo: prev?.batchNo ?? "", millBarcode: "",
  category: prev?.category ?? "", count: prev?.count ?? "", construction: prev?.construction ?? "", finish: prev?.finish ?? "", remark: "", meters: "",
});
const ADD = "__add__";

/**
 * New rolls. Every detail we keep is here, one block per roll. Shirting and suiting are chosen
 * roll by roll (S codes for suiting). Our roll no. can be typed, or left empty for the next number.
 * The merchant is typed; a name already used is matched, not added twice.
 */
export function InwardForm({ merchants, categories: initialCats, nextRollNo, today }: { merchants: string[]; categories: string[]; nextRollNo: number; today: string }) {
  const { t, tx } = useT();
  const router = useRouter();
  const [categories, setCategories] = useState(initialCats);
  const [merchant, setMerchant] = useState("");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState<Row[]>([blank()]);
  const [banner, setBanner] = useState<BannerState>(null);
  const [busy, setBusy] = useState(false);
  const request = useFloorRequest(setBusy, setBanner);
  const [preview, setPreview] = useState<PackingPreview | null>(null);
  const [millScan, setMillScan] = useState("");
  const [adding, setAdding] = useState<number | null>(null);
  const [newCat, setNewCat] = useState("");
  const [tried, setTried] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof Row>(i: number, k: K, v: Row[K]) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const filled = rows.filter((r) => toCm(r.meters));
  const totalMill = filled.reduce((a, r) => a + (toCm(r.meters) ?? 0), 0);
  // Which number each empty roll no. will get, so people see it before saving.
  const typed = new Set(rows.map((r) => r.ourRollNo.trim()).filter(Boolean));
  const auto: string[] = [];
  {
    let n = Math.max(nextRollNo, ...[...typed].filter((x) => /^\d+$/.test(x)).map((x) => Number(x) + 1));
    for (const r of rows) {
      if (r.ourRollNo.trim()) { auto.push(""); continue; }
      while (typed.has(String(n))) n++;
      auto.push(toCm(r.meters) ? String(n++) : "");
    }
  }

  const importFile = async (f: File) => {
    const fd = new FormData();
    fd.set("file", f);
    const r = await request(() => readPackingListAction(fd));
    if (!r) return;
    if (fileRef.current) fileRef.current.value = "";
    if (!r.ok) { setBanner({ kind: "error", text: r.error }); beep("error"); return; }
    if (!r.docs.length) { setBanner({ kind: "error", text: r.warnings[0] ? tx(r.warnings[0]) : t("No rolls found in this file") }); beep("error"); return; }
    if (r.docs.length === 1) applyDoc(r.docs[0]);
    else setPreview(r);
  };

  const applyDoc = (d: PackingPreview["docs"][number]) => {
    setPreview(null);
    setMerchant(d.merchantName ?? "");
    setInvoiceNo(d.invoiceNo);
    if (d.date) setDate(d.date);
    setRows(d.rows.map((x) => ({
      ...blank(), cloth: x.cloth ?? "ROLL", ourRollNo: x.ourRollNo ?? "", materialNo: x.materialNo, rollNo: x.rollNo, batchNo: x.batchNo, meters: x.meters, remark: x.remark,
      category: x.category && categories.includes(x.category) ? x.category : "", count: x.count ?? "",
      construction: x.construction ?? "", finish: x.finish ?? "",
    })));
    setBanner({ kind: d.warnings.length ? "warn" : "ok", text: t("{n} rolls read from bill {bill}", { n: d.rows.length, bill: d.invoiceNo }), sub: d.warnings.length ? d.warnings.map(tx).join(". ") : t("Check the category of each roll, then save") });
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

  const saveCategory = async (i: number) => {
    const r = await request(() => addCategory(newCat), true);
    if (!r) return;
    if (!r.ok) { setBanner({ kind: "error", text: r.error }); return; }
    if (!categories.includes(r.category)) setCategories((c) => [...c, r.category]);
    set(i, "category", r.category);
    setAdding(null);
    setNewCat("");
  };

  const missingCat = filled.some((r) => !r.category);
  const problems = [
    !merchant.trim() ? t("Type the merchant's name") : null,
    !invoiceNo.trim() ? t("Enter the invoice no.") : null,
    !filled.length ? t("Enter the meters for at least one roll") : null,
    missingCat ? t("Choose a category for every roll") : null,
  ].filter(Boolean) as string[];
  const bad = (on: boolean) => (tried && on ? "border-ret ring-4 ring-rose-100" : "");

  const save = async () => {
    setTried(true);
    if (problems.length) {
      setBanner({ kind: "error", text: t("Before saving:"), sub: problems.join(". ") });
      beep("error");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const r = await request(() => createInwardAction({
      merchantName: merchant, invoiceNo, inwardDate: date, kind: "ROLL",
      rows: filled.map((x) => ({
        cloth: x.cloth, ourRollNo: x.ourRollNo || null, materialNo: x.materialNo, rollNo: x.rollNo, batchNo: x.batchNo, millBarcode: x.millBarcode, category: x.category,
        count: x.count ? Number(x.count) : null, construction: x.construction, finish: x.finish, remark: x.remark, millCm: toCm(x.meters)!,
      })),
    }), true);
    if (!r) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    if (!r.ok) { setBanner({ kind: "error", text: r.error }); beep("error"); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
    beep("ok");
    router.push(`/inward/${r.inwardId}?new=1`);
  };

  return (
    <div className="space-y-3">
      <FlowHead icon={<IconInward />} title={t("inward")} sub={t("inwardSub")} tone="bg-inw" />
      <ConnectionNotice />
      <Banner state={banner} onClose={() => setBanner(null)} />

      <section className="card card-pad space-y-3">
        <div className="grid gap-2.5 sm:grid-cols-3">
          <label className="block">
            <span className="label">{t("Merchant *")}</span>
            <input value={merchant} onChange={(e) => setMerchant(e.target.value)} list="merchants" autoComplete="off" placeholder={t("Type the name")} className={`input ${bad(!merchant.trim())}`} />
            <datalist id="merchants">{merchants.map((m) => <option key={m} value={m} />)}</datalist>
          </label>
          <label className="block"><span className="label">{t("Invoice no. *")}</span><input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className={`input ${bad(!invoiceNo.trim())}`} /></label>
          <label className="block"><span className="label">{t("Inward date")}</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input" /></label>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-2.5 ring-1 ring-slate-200">
          <span className="text-sm font-semibold">{t("Rolls in a file?")}</span>
          <label className="btn btn-sm cursor-pointer">
            {t("Import Excel / CSV")}
            <input ref={fileRef} type="file" accept=".xls,.xlsx,.csv,.txt" className="sr-only" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
          </label>
          <a href="/api/template/inward" className="btn btn-sm">{t("Excel template")}</a>
          <a href="/api/template/inward?format=csv" className="btn btn-sm">{t("Sample CSV")}</a>
          <span className="w-full text-xs text-slate-500">{t("One row per roll, with the same columns as this form. The mill's own packing list also works if it has a bill no. and a roll table.")}</span>
        </div>
        {preview && (
          <div className="rounded-xl border-2 border-inw p-3">
            <div className="mb-2 text-sm font-bold">{t("This file has {n} bills. Which one is this delivery?", { n: preview.docs.length })}</div>
            <div className="grid gap-2">
              {preview.docs.map((d) => (
                <button key={d.invoiceNo} onClick={() => applyDoc(d)} className="btn btn-sm justify-start">
                  {t("Bill {bill} · {n} rolls", { bill: d.invoiceNo, n: d.rows.length })} · {d.merchantName ?? t("merchant not found")}{d.date ? ` · ${d.date}` : ""}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="card card-pad space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold">{t("Rolls in this delivery: {n}", { n: filled.length })}</h2>
          <div className="text-sm text-slate-600">{t("Total {m}", { m: mtr(totalMill) })}</div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); addFromMillScan(millScan); }} className="flex items-center gap-2 rounded-xl bg-inw/10 p-1.5">
          <IconScan className="h-5 w-5 shrink-0 text-inw" />
          <input value={millScan} onChange={(e) => setMillScan(e.target.value)} placeholder={t("Scan the mill's barcode to add a roll (optional)")} className="input input-sm" />
        </form>

        {rows.map((r, i) => (
          <div key={i} className="rounded-xl border border-slate-200 p-2.5 transition hover:border-slate-300">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold">{t("Roll {n}", { n: i + 1 })}</span>
              <div role="group" aria-label={t("Cloth")} className="flex overflow-hidden rounded-lg border border-slate-200 text-xs font-semibold">
                {(["ROLL", "SUITING"] as const).map((c) => (
                  <button key={c} type="button" aria-pressed={r.cloth === c} onClick={() => set(i, "cloth", c)} className={`px-2.5 py-1 transition ${r.cloth === c ? "bg-ink text-white" : "bg-white hover:bg-slate-50"}`}>
                    {c === "ROLL" ? t("Shirting") : t("k_SUITING")}
                  </button>
                ))}
              </div>
              {r.millBarcode && <span className="text-xs text-slate-500">{t("mill barcode {code}", { code: r.millBarcode })}</span>}
              {rows.length > 1 && <button onClick={() => setRows((x) => x.filter((_, j) => j !== i))} className="btn btn-sm ml-auto !min-h-7 !px-2" aria-label={t("Remove")}><IconX className="h-4 w-4" /></button>}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
              <label className="block">
                <span className="label">{t("Our roll no.")}</span>
                <input value={r.ourRollNo} onChange={(e) => set(i, "ourRollNo", e.target.value.toUpperCase())} placeholder={auto[i] ? t("Auto: {n}", { n: auto[i] }) : t("Auto")} className="input input-sm" />
              </label>
              <label className="block">
                <span className="label">{t("Mill meters *")}</span>
                <input value={r.meters} onChange={(e) => set(i, "meters", e.target.value.replace(/[^\d.]/g, ""))} inputMode="decimal" className={`input input-sm text-right font-bold ${tried && !filled.length && i === 0 ? "border-ret" : ""}`} />
              </label>
              <label className="block">
                <span className="label">{t("category")} *</span>
                {adding === i ? (
                  <span className="flex gap-1">
                    <input autoFocus value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveCategory(i); } if (e.key === "Escape") setAdding(null); }} placeholder={t("New")} className="input input-sm min-w-0" />
                    <button type="button" onClick={() => saveCategory(i)} className="btn btn-sm btn-primary !px-2">{t("Add")}</button>
                  </span>
                ) : (
                  <select value={r.category} onChange={(e) => (e.target.value === ADD ? (setAdding(i), setNewCat("")) : set(i, "category", e.target.value))} className={`input input-sm ${!r.category && (toCm(r.meters) || tried) ? "border-ret" : ""}`}>
                    <option value="">—</option>
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                    <option value={ADD}>{t("+ Add category")}</option>
                  </select>
                )}
              </label>
              <F label={t("count")} v={r.count} on={(v) => set(i, "count", v.replace(/\D/g, ""))} num />
              <F label={t("Mill roll no.")} v={r.rollNo} on={(v) => set(i, "rollNo", v)} />
              <F label={t("Material no.")} v={r.materialNo} on={(v) => set(i, "materialNo", v)} />
              <F label={t("Batch / lot no.")} v={r.batchNo} on={(v) => set(i, "batchNo", v)} />
              <F label={t("Construction")} v={r.construction} on={(v) => set(i, "construction", v)} />
              <F label={t("Finish")} v={r.finish} on={(v) => set(i, "finish", v)} />
              <div className="col-span-2 sm:col-span-3"><F label={t("Remark")} v={r.remark} on={(v) => set(i, "remark", v)} /></div>
            </div>
          </div>
        ))}
        <button onClick={() => setRows((r) => [...r, blank(r[r.length - 1])])} className="btn w-full border-dashed">{t("+ Add another roll")}</button>
      </section>

      <div className="sticky bottom-16 z-10 lg:bottom-2">
        <button onClick={save} disabled={busy} className="btn btn-lg btn-go w-full shadow-lg">
          ✓ {t(filled.length === 1 ? "Save {n} roll and make labels" : "Save {n} rolls and make labels", { n: filled.length })}
        </button>
        {tried && problems.length > 0 && <div className="mt-1 rounded-lg bg-white p-1.5 text-center text-sm font-semibold text-ret shadow">{problems.join(" · ")}</div>}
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
