import type { EventType } from "@prisma/client";

/** Plain words and colours for each kind of event. */
export const EVENT_WORD: Record<EventType, { text: string; tone: string; dot: string }> = {
  INWARD: { text: "Inventory received", tone: "bg-indigo-100 text-indigo-900", dot: "bg-indigo-500" },
  LABEL_PRINTED: { text: "Label printed", tone: "bg-slate-100 text-slate-700", dot: "bg-slate-400" },
  LABEL_REPRINTED: { text: "Label reprinted", tone: "bg-amber-100 text-amber-900", dot: "bg-amber-500" },
  PUT_AWAY: { text: "Location assigned", tone: "bg-blue-100 text-blue-900", dot: "bg-blue-500" },
  TAKEN_OUT: { text: "Taken out", tone: "bg-violet-100 text-violet-900", dot: "bg-violet-500" },
  RACK_MISMATCH: { text: "Location mismatch", tone: "bg-rose-100 text-rose-900", dot: "bg-rose-500" },
  CUT: { text: "Cut recorded", tone: "bg-orange-100 text-orange-900", dot: "bg-orange-500" },
  CHILD_MADE: { text: "Piece created", tone: "bg-orange-100 text-orange-900", dot: "bg-orange-500" },
  SENT: { text: "Sent", tone: "bg-emerald-100 text-emerald-900", dot: "bg-emerald-500" },
  RETURNED: { text: "Returned", tone: "bg-pink-100 text-pink-900", dot: "bg-pink-500" },
  MOVED: { text: "Moved", tone: "bg-cyan-100 text-cyan-900", dot: "bg-cyan-500" },
  MARKED_DAMAGED: { text: "Marked damaged", tone: "bg-rose-100 text-rose-900", dot: "bg-rose-500" },
  CORRECTION: { text: "Measurement corrected", tone: "bg-amber-100 text-amber-900", dot: "bg-amber-500" },
  FORM_CHANGED: { text: "Form changed", tone: "bg-indigo-100 text-indigo-900", dot: "bg-indigo-400" },
  DELIVERY_ADDED: { text: "Added to a delivery", tone: "bg-emerald-50 text-emerald-900", dot: "bg-emerald-400" },
  DELIVERY_REMOVED: { text: "Removed from delivery", tone: "bg-slate-100 text-slate-700", dot: "bg-slate-400" },
};
