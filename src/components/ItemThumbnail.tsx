import type { ItemKind } from "@prisma/client";

/** Schematic textile forms, not photographs or invented product details. */
export function ItemThumbnail({ kind, className = "" }: { kind: ItemKind | string; className?: string }) {
  return <span aria-hidden="true" className={`item-thumbnail ${className}`}>
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
      {kind === "ROLL" ? <>
        <path d="M13 11h23c5 0 9 6 9 13s-4 13-9 13H13" fill="currentColor" fillOpacity=".08" />
        <ellipse cx="13" cy="24" rx="9" ry="13" fill="#fff" />
        <ellipse cx="13" cy="24" rx="3.5" ry="5.5" />
        <path d="M16 14h22M19 18h22M19 30h22M16 34h22" opacity=".45" />
      </> : kind === "SUITING" ? <>
        <path d="M7 12l29-3 6 9-29 5zM13 23v16l29-5V18M7 12v17l6 10" fill="currentColor" fillOpacity=".08" />
        <path d="M17 16l21-3M20 21v14M26 20v14M32 19v14" opacity=".55" />
      </> : kind === "TAGA" ? <>
        <rect x="7" y="11" width="34" height="26" rx="6" fill="currentColor" fillOpacity=".08" />
        <path d="M13 17h22M13 21h22M13 25h22M13 29h22M13 33h22" opacity=".7" /><path d="M25 11v26" />
      </> : kind === "THAAN" ? <>
        <path d="M7 11h34v10H7zM7 21h34v9H7zM7 30h34v7H7z" fill="currentColor" fillOpacity=".08" />
        <path d="M13 16h22M12 25h23M12 34h23" opacity=".55" />
      </> : kind === "CUT" ? <>
        <path d="M12 8h24l5 29-30 3L7 20z" fill="currentColor" fillOpacity=".08" />
        <path d="M12 8l5 9-10 3M17 17h19M14 23h21M13 29h23M13 35h24" opacity=".7" strokeDasharray="2.8 2.8" />
      </> : <><rect x="8" y="11" width="32" height="26" rx="3" fill="currentColor" fillOpacity=".08" /><path d="M14 17h20M14 23h20M14 29h20" /></>}
    </svg>
  </span>;
}
