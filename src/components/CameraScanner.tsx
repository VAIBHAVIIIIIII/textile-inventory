"use client";
import { useEffect, useRef, useState } from "react";
import { IconX } from "./icons";
import { useT } from "./lang";

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

/**
 * Phone camera scanning, the backup when the handheld scanner is away. Uses the browser's
 * own barcode reader where there is one (Chrome on Android) and ZXing everywhere else.
 */
export function CameraScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const { t } = useT();
  const [error, setError] = useState<string | null>(null);
  const cb = useRef(onCode);
  cb.current = onCode;

  useEffect(() => {
    let stop = false;
    let stream: MediaStream | null = null;
    let controls: { stop: () => void } | null = null;
    const done = (c: string) => {
      if (stop) return;
      stop = true;
      cb.current(c);
    };
    (async () => {
      try {
        const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector;
        if (BD) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          if (!video.current) return;
          video.current.srcObject = stream;
          await video.current.play();
          const det = new BD({ formats: ["code_128", "qr_code"] });
          const tick = async () => {
            if (stop || !video.current) return;
            try {
              const found = await det.detect(video.current);
              if (found[0]?.rawValue) return done(found[0].rawValue);
            } catch {
              /* keep trying */
            }
            requestAnimationFrame(tick);
          };
          tick();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const reader = new BrowserMultiFormatReader();
          controls = await reader.decodeFromVideoDevice(undefined, video.current!, (res) => {
            if (res) done(res.getText());
          });
        }
      } catch {
        setError(t("The camera could not start. Allow camera use for this site, or type the code."));
      }
    })();
    return () => {
      stop = true;
      controls?.stop();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div data-camera-open className="fixed inset-0 z-50 flex flex-col bg-black/90 p-4 text-white">
      <div className="flex items-center justify-between">
        <div className="text-lg font-bold">{t("Point the camera at the barcode")}</div>
        <button type="button" onClick={onClose} className="rounded-full bg-white/20 p-3" aria-label={t("Close camera")}>
          <IconX className="h-7 w-7" />
        </button>
      </div>
      <div className="relative mt-4 flex flex-1 items-center justify-center overflow-hidden rounded-2xl">
        <video ref={video} playsInline muted className="h-full w-full object-cover" />
        <div className="pointer-events-none absolute inset-x-8 top-1/2 h-32 -translate-y-1/2 rounded-xl border-4 border-emerald-400" />
      </div>
      {error && <div className="mt-4 rounded-xl bg-rose-600 p-4 text-lg font-bold">{error}</div>}
    </div>
  );
}
