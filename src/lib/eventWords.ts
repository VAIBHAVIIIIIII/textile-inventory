import type { EventType } from "@prisma/client";

/** Plain words and colours for each kind of event. */
export const EVENT_WORD: Record<EventType, { text: string; tone: string }> = {
  INWARD: { text: "Came in", tone: "bg-indigo-100 text-indigo-900" },
  LABEL_PRINTED: { text: "Label printed", tone: "bg-slate-100 text-slate-700" },
  LABEL_REPRINTED: { text: "Label reprinted", tone: "bg-amber-100 text-amber-900" },
  PUT_AWAY: { text: "Put in rack", tone: "bg-blue-100 text-blue-900" },
  TAKEN_OUT: { text: "Taken out", tone: "bg-violet-100 text-violet-900" },
  RACK_MISMATCH: { text: "Wrong rack", tone: "bg-rose-100 text-rose-900" },
  CUT: { text: "Cut", tone: "bg-orange-100 text-orange-900" },
  CHILD_MADE: { text: "Piece made", tone: "bg-orange-100 text-orange-900" },
  SENT: { text: "Sent", tone: "bg-emerald-100 text-emerald-900" },
  RETURNED: { text: "Returned", tone: "bg-pink-100 text-pink-900" },
  MOVED: { text: "Moved", tone: "bg-cyan-100 text-cyan-900" },
  MARKED_DAMAGED: { text: "Marked damaged", tone: "bg-rose-100 text-rose-900" },
  CORRECTION: { text: "Correction", tone: "bg-amber-100 text-amber-900" },
};
