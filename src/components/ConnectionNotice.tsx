"use client";
import { useCallback, useEffect, useState } from "react";
import type { BannerState } from "./Banner";
import { translate } from "@/lib/i18n";
import { useT } from "./lang";
import { beep } from "./feedback";

export function useConnection() {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const change = () => setOffline(!navigator.onLine);
    change();
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    return () => {
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
    };
  }, []);
  return offline;
}

/** Do not silently retry a mutation: a lost response could mean it already applied. */
export function useFloorRequest(setBusy: (busy: boolean) => void, setBanner: (banner: BannerState) => void) {
  const { lang } = useT();
  return useCallback(async <T,>(call: () => Promise<T>, mutation = false): Promise<T | null> => {
    if (!navigator.onLine) {
      setBanner({ kind: "warn", text: translate(lang, "Offline. Nothing was sent. Keep this screen open and retry after reconnecting.") });
      return null;
    }
    setBusy(true);
    try {
      return await call();
    } catch {
      setBanner({ kind: "error", text: translate(lang, mutation ? "Connection lost. Save not confirmed. Check the history before retrying." : "Cannot reach the server. Keep this screen open and try again after reconnecting.") });
      beep("error");
      return null;
    } finally {
      setBusy(false);
    }
  }, [setBusy, setBanner, lang]);
}

export function ConnectionNotice() {
  const { t } = useT();
  const offline = useConnection();
  return offline ? (
    <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-950">
      {t("Offline. Manual typing is available, but lookup and saving need a server connection. Keep this screen open.")}
    </div>
  ) : null;
}
