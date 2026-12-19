import "server-only";
import bwipjs from "bwip-js/node";

/** Code 128 as an SVG string. Only our code goes in: never a web address or mill data. */
export function code128Svg(text: string, opts: { height?: number } = {}) {
  return bwipjs.toSVG({ bcid: "code128", text, scale: 2, height: opts.height ?? 12, includetext: false, paddingwidth: 0, paddingheight: 0 });
}

/** Optional small QR with the same code, for phone scanning. */
export function qrSvg(text: string) {
  return bwipjs.toSVG({ bcid: "qrcode", text, scale: 2});
}
