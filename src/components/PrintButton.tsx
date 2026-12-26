"use client";
import { useT } from "./lang";

export function PrintButton() {
  const { t } = useT();
  return <button onClick={() => window.print()} className="btn btn-sm btn-primary">{t("Print or save as PDF")}</button>;
}
