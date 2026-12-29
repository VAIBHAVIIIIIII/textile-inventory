"use client";
import { useRouter } from "next/navigation";
import { ScanBox } from "./ScanBox";
import { useT } from "./lang";

/** Scanning on the home screen opens the Scan screen with that code. */
export function HomeScan() {
  const router = useRouter();
  const { t } = useT();
  return <ScanBox prompt={t("scanAnything")} sub={t("Roll, piece or rack")} onScan={(c) => router.push(`/scan?code=${encodeURIComponent(c)}`)} autoFocus={false} allowLocation />;
}
