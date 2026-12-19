"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseScan } from "@/lib/codes";
import { ScanBox } from "./ScanBox";
import { Banner, type BannerState } from "./Banner";
import { beep } from "./feedback";

/** Reprint a damaged label: scan or type the code from the old label. The reprint is logged. */
export function ReprintScan() {
  const router = useRouter();
  const [banner, setBanner] = useState<BannerState>(null);
  return (
    <div className="space-y-3">
      <ScanBox
        prompt="Reprint a label"
        sub="Scan the old label, or type its code"
        tone="bg-slate-700"
        onScan={(raw) => {
          const p = parseScan(raw);
          if (p.type === "item" || p.type === "rack") router.push(`/labels/print?codes=${p.code}`);
          else { setBanner({ kind: "error", text: p.type === "typo" ? p.message : `${raw} is not one of our codes` }); beep("error"); }
        }}
      />
      <Banner state={banner} />
    </div>
  );
}
