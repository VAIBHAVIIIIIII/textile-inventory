"use client";
import { useT } from "./lang";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseScan } from "@/lib/codes";
import { ScanBox } from "./ScanBox";
import { Banner, type BannerState } from "./Banner";
import { beep } from "./feedback";

/** Reprint a damaged label: scan or type the code from the old label. The reprint is logged. */
export function ReprintScan() {
  const { t } = useT();
  const router = useRouter();
  const [banner, setBanner] = useState<BannerState>(null);
  return (
    <div className="space-y-3">
      <ScanBox
        prompt={t("Reprint a label")}
        sub={t("Scan the old label, or type its code")}
        tone="bg-slate-700" allowLocation
        onScan={(raw) => {
          const p = parseScan(raw);
          if (p.type === "item" || p.type === "rack") router.push(`/labels/print?codes=${p.code}`);
          else { setBanner({ kind: "error", text: p.type === "typo" ? t(p.message) : t("{code} is not one of our codes", { code: raw }) }); beep("error"); }
        }}
      />
      <Banner state={banner} />
    </div>
  );
}
