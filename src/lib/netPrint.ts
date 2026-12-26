import net from "node:net";

/**
 * Sends ZPL straight to a label printer on the shop Wi-Fi (raw port 9100, which Zebra and most
 * ZPL-speaking printers like TSC and Xprinter accept). This runs on the computer that serves the
 * app, so that computer must be on the same Wi-Fi as the printer. A browser alone can't do this.
 */
export function sendZpl(host: string, port: number, data: string, timeoutMs = 6000): Promise<void> {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port });
    const done = (e?: Error) => { sock.destroy(); if (e) reject(e); else resolve(); };
    sock.setTimeout(timeoutMs, () => done(new Error("timeout")));
    sock.on("error", (e) => done(e));
    sock.on("connect", () => sock.end(data, "utf8", () => done()));
  });
}
