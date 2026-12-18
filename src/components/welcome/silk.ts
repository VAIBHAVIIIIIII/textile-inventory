type Point = [number, number];
type Row = { roll: string; design: string; meters: number; grade: string };
type Bill = { bill: string; rolls: Row[] };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const arc = (t: number) => { const p = clamp(t); return p * p * (3 - 2 * p); };
const W = 720, H = 880, TEX_W = 300, TEX_H = 450;

/** The ink and weave share one texture. Mapping that texture onto each cloth band
 * keeps letters attached to the silk as it folds, slides and catches the light. */
function texture(bills: Bill[]) {
  const tile = document.createElement("canvas");
  tile.width = TEX_W * 2;
  tile.height = TEX_H * 2;
  const g = tile.getContext("2d")!;
  g.scale(2, 2);
  const base = g.createLinearGradient(0, 0, TEX_W, 0);
  ["#b59667", "#f3e3bf", "#fff2d7", "#e4cda3", "#f6e6c9", "#c6a777"].forEach((color, j) => base.addColorStop(j / 5, color));
  g.fillStyle = base;
  g.fillRect(0, 0, TEX_W, TEX_H);
  for (let y = 0; y < TEX_H; y += 3) {
    g.fillStyle = y % 9 === 0 ? "#fff9e466" : "#795b3218";
    g.fillRect(0, y, TEX_W, 0.45);
  }
  for (let x = 1; x < TEX_W; x += 3) {
    g.fillStyle = x % 9 === 1 ? "#5b441e24" : "#fff9e435";
    g.fillRect(x, 0, 0.48, TEX_H);
  }
  for (const x of [5, 9, TEX_W - 10, TEX_W - 6]) {
    g.fillStyle = x === 5 || x === TEX_W - 6 ? "#744f36" : "#a5814c";
    g.fillRect(x, 0, 1, TEX_H);
  }
  const ink = "#2b2923";
  const label = (s: string, x: number, y: number, size = 11, bold = false, right = false) => {
    g.fillStyle = ink;
    g.font = `${bold ? 700 : 500} ${size}px "Courier New", monospace`;
    g.textAlign = right ? "right" : "left";
    g.fillText(s, x, y);
  };
  bills.slice(0, 2).forEach((bill, j) => {
    const o = 19 + j * 226;
    label("SAMPLE WEAVING MILLS", 20, o + 15, 18, true);
    label("PACKING RECEIPT  /  " + bill.bill, 20, o + 34, 11, true);
    g.fillStyle = "#64472f";
    g.fillRect(20, o + 44, 260, 0.8);
    label("ROLL       DESIGN         METERS", 20, o + 60, 10, true);
    bill.rolls.slice(0, 6).forEach((r, n) => {
      label(r.roll, 20, o + 80 + n * 13);
      label(r.design, 105, o + 80 + n * 13);
      label(r.meters.toFixed(2), 280, o + 80 + n * 13, 11, false, true);
    });
    label(`TOTAL  ${bill.rolls.length} ROLLS`, 20, o + 166, 13, true);
    label(`${bill.rolls.reduce((sum, r) => sum + r.meters, 0).toFixed(2)} m`, 280, o + 166, 13, true, true);
    g.fillStyle = ink;
    for (let x = 20; x < 180; x += 4) g.fillRect(x, o + 176, x % 7 < 4 ? 2 : 1, 15);
    label("ROLLCALL / SAMPLE", 280, o + 203, 9, false, true);
  });
  return tile;
}

function roller(g: CanvasRenderingContext2D, x: number, y: number, width: number, tilt: number, green: boolean, alpha: number, flow: number) {
  g.save();
  g.globalAlpha = alpha;
  g.transform(1, tilt, 0, 1, x, y);
  const r = 28;
  const body = g.createLinearGradient(0, -r, 0, r);
  (green ? ["#ace7ce", "#297a65", "#144c3d", "#09221e"] : ["#e5ebea", "#7e9295", "#3d5153", "#162225"]).forEach((c, n) => body.addColorStop([0, .27, .62, 1][n], c));
  g.shadowColor = "#0009"; g.shadowBlur = 25; g.shadowOffsetY = 22;
  g.fillStyle = body;
  g.beginPath(); g.roundRect(-width / 2, -r, width, 2 * r, 10); g.fill();
  g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.save(); g.clip();
  g.fillStyle = "#fff2";
  for (let yy = -r + flow % 5; yy < r; yy += 5) g.fillRect(-width / 2, yy, width, 0.5);
  g.restore();
  for (const e of [width / 2 - 2, -width / 2 + 2]) {
    for (const [rx, ry, color] of [[15, r, "#263235"], [12, r - 4, "#080f11"], [7, r / 2, green ? "#339774" : "#547070"], [3, 6, "#0b1417"]] as const) {
      g.fillStyle = color;
      g.beginPath(); g.ellipse(e, 0, rx, ry, 0, 0, Math.PI * 2); g.fill();
    }
  }
  g.restore();
}

/** Draw a continuous sheet as short textured bands, including the tighter folds at each axle. */
export function silkRenderer(canvas: HTMLCanvasElement, bills: Bill[]) {
  const g = canvas.getContext("2d");
  if (!g) return () => {};
  const ink = texture(bills);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * ratio;
  canvas.height = H * ratio;
  const steps = [0.38, 0.56, 0.70];

  return (threaded: number, flow: number, time: number) => {
    const depth = clamp(threaded);
    const tilt = -0.105 * depth;
    const projected = (t: number): [Point, Point] => {
      const k = steps.map((s) => arc((t - s + .042) / .084));
      const bends = steps.map((s) => Math.exp(-Math.pow((t - s) / 0.05, 2)));
      const wave = Math.sin(t * 16 - time * 1.8);
      const width = 250 - depth * (76 - 36 * t + 21 * Math.max(...bends)) + wave * 3;
      const x = 360 + depth * (-170 + 116 * k[0] + 104 * k[1] + 108 * k[2] - 21 * t) + wave * (5 + depth * 4);
      const y = t * H;
      return [[x - width / 2, y - width / 2 * tilt], [x + width / 2, y + width / 2 * tilt + 3 * wave]];
    };
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.clearRect(0, 0, W, H);
    if (depth > 0.01) for (const [i, t] of steps.entries()) {
      const [l, r] = projected(t - .026);
      roller(g, (l[0] + r[0]) / 2 - 15 * depth, t * H + 13, 185 + depth * 28, tilt, i === 1, depth, flow);
    }
    const bands = 145;
    let luma = 0;
    for (let j = 0; j < bands; j++) {
      const t = j / bands;
      const [[x0, y0], [x1, y1]] = projected(t);
      const [[x2, y2], [x3, y3]] = projected((j + 1.08) / bands);
      const pitch = H / bands * (depth ? 1.17 : 1);
      const start = ((flow + j * pitch) % TEX_H + TEX_H) % TEX_H;
      const strip = pitch * 1.08;
      luma = Math.sin(t * 23 - time * 1.5);
      g.save();
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x3, y3); g.lineTo(x2, y2); g.closePath(); g.clip();
      g.transform((x1 - x0) / TEX_W, (y1 - y0) / TEX_W, (x2 - x0) / strip, (y2 - y0) / strip, x0, y0);
      const first = Math.min(strip, TEX_H - start);
      g.drawImage(ink, 0, start * 2, TEX_W * 2, first * 2, 0, 0, TEX_W + 3, first + .1);
      if (first < strip) g.drawImage(ink, 0, 0, TEX_W * 2, (strip - first) * 2, 0, first, TEX_W + 3, strip - first);
      const fold = steps.reduce((max, s) => Math.max(max, depth * Math.exp(-Math.pow((t - s - .014) / .018, 2))), 0);
      g.fillStyle = fold > .12 ? `rgba(67,41,21,${fold * .32})` : `rgba(255,254,232,${Math.max(0, luma) * .16})`;
      g.fillRect(-2, 0, TEX_W + 6, strip + 1);
      g.restore();
    }
  };
}
