import type { EventType } from "@prisma/client";

/** Plain event labels; color is reserved for exceptions. */
export const EVENT_WORD: Record<EventType, { text: string; tone: string; dot: string }> = {
  INWARD: { text: "Inventory received", tone: "bg-slate-100 text-slate-700", dot: "bg-indigo-500" },
  LABEL_PRINTED: { text: "Label printed", tone: "bg-slate-100 text-slate-700", dot: "bg-slate-400" },
  LABEL_REPRINTED: { text: "Label reprinted", tone: "bg-slate-100 text-slate-700", dot: "bg-amber-500" },
  PUT_AWAY: { text: "Location assigned", tone: "bg-slate-100 text-slate-700", dot: "bg-blue-500" },
  TAKEN_OUT: { text: "Taken out", tone: "bg-slate-100 text-slate-700", dot: "bg-violet-500" },
  RACK_MISMATCH: { text: "Location mismatch", tone: "bg-rose-100 text-rose-900", dot: "bg-rose-500" },
  CUT: { text: "Cut recorded", tone: "bg-slate-100 text-slate-700", dot: "bg-orange-500" },
  CHILD_MADE: { text: "Piece created", tone: "bg-slate-100 text-slate-700", dot: "bg-orange-500" },
  SENT: { text: "Sent", tone: "bg-slate-100 text-slate-700", dot: "bg-emerald-500" },
  RETURNED: { text: "Returned", tone: "bg-slate-100 text-slate-700", dot: "bg-pink-500" },
  MOVED: { text: "Moved", tone: "bg-slate-100 text-slate-700", dot: "bg-cyan-500" },
  MARKED_DAMAGED: { text: "Marked damaged", tone: "bg-rose-100 text-rose-900", dot: "bg-rose-500" },
  CORRECTION: { text: "Measurement corrected", tone: "bg-slate-100 text-slate-700", dot: "bg-amber-500" },
  FORM_CHANGED: { text: "Form changed", tone: "bg-slate-100 text-slate-700", dot: "bg-indigo-400" },
  DELIVERY_ADDED: { text: "Added to a delivery", tone: "bg-slate-100 text-slate-700", dot: "bg-emerald-400" },
  DELIVERY_REMOVED: { text: "Removed from delivery", tone: "bg-slate-100 text-slate-700", dot: "bg-slate-400" },
};
