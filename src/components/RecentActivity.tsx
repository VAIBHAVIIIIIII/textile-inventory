"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { EventType } from "@prisma/client";
import { fmtDateTime } from "@/lib/dates";
import { EVENT_WORD } from "@/lib/eventWords";
import { useT } from "./lang";
import { IconActivity, IconAlert, IconX } from "./icons";

type ActivityEvent = {
  id: number; type: EventType; at: string; note: string | null; warning: boolean;
  user: { name: string }; item: { code: string } | null;
};

/** Mounted only while the panel is open; polling pauses while the tab is hidden. */
export function RecentActivity({ sup, onClose, modal }: { sup: boolean; onClose: () => void; modal: boolean }) {
  const { lang, t, tx } = useT();
  const path = usePathname();
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  const refresh = useCallback(async () => {
    if (document.visibilityState === "hidden" || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const response = await fetch("/api/activity", { cache: "no-store", signal: controller.signal });
      if (response.status === 401 || response.status === 403) setEvents(null);
      if (!response.ok) throw new Error("Activity unavailable");
      const result: { events: ActivityEvent[] } = await response.json();
      if (!controller.signal.aborted) {
        setEvents(result.events);
        setFailed(false);
      }
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }, []);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(refresh, 30000);
    const wake = () => { if (!document.hidden) void refresh(); };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      request.current?.abort();
      request.current = null;
    };
  }, [refresh, path]);

  useEffect(() => {
    if (modal && dialog.current && !dialog.current.open) dialog.current.showModal();
    closeButton.current?.focus();
  }, [modal]);

  const content = (
    <>
      <header className="activity-header flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-4">
        <div className="min-w-0">
          <h2 id="activity-heading" className="flex items-center gap-2 text-base"><IconActivity className="h-5 w-5 text-brand" />{t("Recent activity")}</h2>
          <p className="mt-1 text-xs text-slate-500">{t(sup ? "Latest warehouse entries" : "Your latest entries")}</p>
        </div>
        <button ref={closeButton} type="button" onClick={onClose} aria-label={t("Close activity panel")} className="btn btn-sm shrink-0"><IconX className="h-4 w-4" /></button>
      </header>
      <div className="activity-toolbar flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
        <span className="text-xs text-slate-500">{t("Latest 20 entries")}</span>
        <button type="button" disabled={busy} onClick={refresh} className="btn btn-sm">{t("Refresh")}</button>
      </div>
      {failed && <div role="status" className="mx-4 mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{t(events ? "Unable to refresh. Showing the last loaded activity." : "Unable to load activity. Try refreshing.")}</div>}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain" aria-busy={busy}>
        {events === null && !failed && <p role="status" className="px-4 py-8 text-center text-sm text-slate-500">{t("Loading activity…")}</p>}
        {events?.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">{t("Nothing yet.")}</p>}
        <ol className="activity-timeline divide-y divide-slate-100">
          {events?.map((e) => (
            <li key={e.id} className={`activity-entry flex gap-3 px-4 py-3 ${e.warning ? "bg-rose-50/60" : ""}`}>
              {e.warning ? <IconAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" /> : <span className={`activity-event-dot mt-1.5 h-2 w-2 shrink-0 rounded-full ${EVENT_WORD[e.type].dot}`} />}
              <div className="min-w-0 flex-1 break-words">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm">
                  <span className="font-semibold">{t(EVENT_WORD[e.type].text)}</span>
                  {e.item && <Link href={`/item/${encodeURIComponent(e.item.code)}`} onClick={modal ? onClose : undefined} className="code text-brand hover:underline">{e.item.code}</Link>}
                </div>
                {e.note && <p className="mt-1 text-sm text-slate-600">{tx(e.note)}</p>}
                <div className="mt-1 text-xs text-slate-500">{e.user.name} · {fmtDateTime(new Date(e.at), lang)}</div>
              </div>
            </li>
          ))}
        </ol>
      </div>
      {sup && <footer className="activity-footer shrink-0 border-t border-slate-200 p-4"><Link href="/today" onClick={modal ? onClose : undefined} className="btn w-full">{t("View daily report")}</Link></footer>}
    </>
  );
  return modal ? (
    <dialog ref={dialog} id="recent-activity-panel" className="activity-drawer no-print" aria-labelledby="activity-heading" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="flex h-full min-h-0 flex-col bg-white">{content}</div>
    </dialog>
  ) : (
    <aside id="recent-activity-panel" aria-labelledby="activity-heading" onKeyDown={(event) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } }} className="activity-sidebar no-print"><div className="sticky top-0 flex h-dvh min-h-0 flex-col overflow-hidden bg-white">{content}</div></aside>
  );
}
