import type { Key } from "./i18n";

/** The floor actions: one colour each, used on tiles, headers and scan boxes. */
export const FLOWS = {
  inward: { href: "/inward/new", k: "inward" as Key, sub: "inwardSub" as Key, tone: "bg-inw" },
  putAway: { href: "/put-away", k: "putAway" as Key, sub: "putAwaySub" as Key, tone: "bg-put" },
  takeOut: { href: "/take-out", k: "takeOut" as Key, sub: "takeOutSub" as Key, tone: "bg-out" },
  cut: { href: "/cut", k: "cut" as Key, sub: "cutSub" as Key, tone: "bg-cut" },
  send: { href: "/send", k: "send" as Key, sub: "sendSub" as Key, tone: "bg-send" },
  ret: { href: "/return", k: "returnPiece" as Key, sub: "returnSub" as Key, tone: "bg-ret" },
  move: { href: "/put-away?mode=move", k: "move" as Key, sub: "moveSub" as Key, tone: "bg-mov" },
};
