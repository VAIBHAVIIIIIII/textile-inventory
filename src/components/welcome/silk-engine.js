// The welcome page's 3D story: one strip of black silk printed with sample mill bills, drawn with three.js.
// It winds over rollers, straightens, runs under a reader, sits behind the cash book, feeds a box that sends
// stock to the marketplaces, and ends back on the rollers. Scroll is smoothed every frame; each scene holds,
// then glides into the next. startSilk returns a function that stops the loop and frees the GPU.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export function startSilk(root) {
let stopped = false, raf = 0;

const $ = (id) => root.querySelector("#" + id);
const msg = $("msg");
const canvas = $("gl");
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const inr = (n) => "₹" + Math.round(Math.abs(n)).toLocaleString("en-IN");

/* ---------- Sample bills printed on the paper (all made up) ---------- */
const BILLS = [
  { n: "SAMPLE WEAVING MILLS", t: "COTTON", c: "#3b82f6", d: "16/12/26 11:15", b: "0411", l: [["Poplin 58in, roll 7", "48.20"], ["Poplin 58in, roll 8", "51.00"], ["Cambric 44in, roll 2", "39.60"]], tot: "₹21,840" },
  { n: "DEMO SILK HOUSE", t: "SILK", c: "#f97316", d: "14/12/26 16:02", b: "0388", l: [["Banarasi 44in", "24.00"], ["Crepe 44in", "36.50"]], tot: "₹38,410" },
  { n: "TEST DENIM WORKS", t: "DENIM", c: "#8b5cf6", d: "13/12/26 10:40", b: "1170", l: [["Stretch 12oz", "60.00"], ["Rigid 14oz", "55.40"], ["Black 10oz", "42.00"], ["Indigo 11oz", "38.75"]], tot: "₹49,960" },
  { n: "SAMPLE LINEN MILL", t: "LINEN", c: "#10b981", d: "12/12/26 15:18", b: "0294", l: [["Pure linen 60s", "30.00"], ["Linen blend", "44.50"]], tot: "₹27,330" },
  { n: "MODEL COTTON CO.", t: "COTTON", c: "#3b82f6", d: "11/12/26 12:01", b: "0907", l: [["Cotton satin", "52.30"], ["Voile 44in", "40.00"], ["Mulmul 44in", "35.80"]], tot: "₹23,615" },
  { n: "SAMPLE RAYON TRADERS", t: "RAYON", c: "#eab308", d: "10/12/26 09:21", b: "0552", l: [["Rayon print", "65.00"], ["Rayon plain", "71.35"]], tot: "₹18,650" },
  { n: "DEMO DYE HOUSE", t: "JOB WORK", c: "#ec4899", d: "09/12/26 18:47", b: "0133", l: [["Dyeing, lot 22", "120.0"], ["Washing", "120.0"], ["Folding", "80.0"]], tot: "₹6,240" },
  { n: "TRIAL TEXTILES", t: "POLY", c: "#06b6d4", d: "08/12/26 13:05", b: "0718", l: [["Georgette 44in", "45.00"], ["Chiffon 44in", "38.20"]], tot: "₹15,980" },
];

// Silk colours to try. ink is the print colour (r,g,b), edge and mid are the ground across the width.
const SILKS = [
  { id: "royal-blue", name: "Royal blue", sw: "#1f3fa8", edge: "#0b1a4f", mid: "#2346b8", ink: "228,234,244", gold: "#cfd8e6", fleck: "190,210,255", sheen: 0x9fc3ff, spec: 0xdbe7ff },
  { id: "antique-gold", name: "Antique gold", sw: "#d9ac4c", edge: "#7d5719", mid: "#e2b955", ink: "58,36,6", gold: "#5a3b0b", fleck: "255,240,190", sheen: 0xffe2a0, spec: 0xfff0c8 },
  { id: "midnight-black", name: "Midnight black", sw: "#1b1b20", edge: "#040405", mid: "#24242b", ink: "236,206,140", gold: "#c9a24f", fleck: "200,200,220", sheen: 0xa7a7ba, spec: 0xe2e2ee },
  { id: "rani-pink", name: "Rani pink", sw: "#d81b78", edge: "#7c0742", mid: "#e0217f", ink: "255,228,160", gold: "#f1c96b", fleck: "255,200,230", sheen: 0xffa8d4, spec: 0xffdcee },
  { id: "wine-red", name: "Wine red", sw: "#8a1636", edge: "#4a0a1c", mid: "#8a1636", ink: "246,223,164", gold: "#d9b45f", fleck: "255,190,200", sheen: 0xff8fae, spec: 0xffd9e2 },
];

function drawPaper(scale, C) {
  const W = 1024 * scale, RH = 768 * scale, H = RH * BILLS.length;
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const ink = (a) => `rgba(${C.ink},${a})`;
  // silk ground, darker at the edges, with a fine plain weave, flecks of sheen and a selvedge on both edges
  const ground = g.createLinearGradient(0, 0, W, 0);
  ground.addColorStop(0, C.edge); ground.addColorStop(0.5, C.mid); ground.addColorStop(1, C.edge);
  g.fillStyle = ground; g.fillRect(0, 0, W, H);
  g.fillStyle = "rgba(0,0,0,0.10)";
  for (let y = 0; y < H; y += 3 * scale) g.fillRect(0, y, W, scale);
  g.fillStyle = `rgba(${C.fleck},0.05)`;
  for (let x = 0; x < W; x += 3 * scale) g.fillRect(x, 0, scale, H);
  let rf = 3; const rr = () => ((rf = (rf * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 4000 * scale; i++) { g.fillStyle = `rgba(${C.fleck},${rr() * 0.06})`; g.fillRect(rr() * W, rr() * H, 7 * scale, 0.8 * scale); }
  g.fillStyle = C.gold; g.fillRect(18 * scale, 0, 5 * scale, H); g.fillRect(W - 23 * scale, 0, 5 * scale, H); g.fillRect(30 * scale, 0, 1.5 * scale, H); g.fillRect(W - 31.5 * scale, 0, 1.5 * scale, H);
  const s = scale, P = 86 * s, mono = (w, px) => `${w} ${px * s}px "JetBrains Mono", ui-monospace, monospace`;
  let rnd = 7; const r = () => ((rnd = (rnd * 9301 + 49297) % 233280) / 233280);
  BILLS.forEach((b, k) => {
    const y0 = k * RH;
    g.fillStyle = ink(1); g.font = mono(700, 46); g.textBaseline = "alphabetic"; g.textAlign = "left";
    g.fillText(b.n, P, y0 + 112 * s);
    g.fillStyle = ink(0.62); g.font = mono(400, 24);
    g.fillText(`${b.d}   BILL ${b.b}`, P, y0 + 152 * s);
    // category chip
    g.font = mono(500, 20); const tw = g.measureText(b.t).width, cw = tw + 56 * s, cx = W - P - cw, cy = y0 + 132 * s;
    g.strokeStyle = ink(0.45); g.lineWidth = 2 * s; g.beginPath(); g.roundRect(cx, cy, cw, 36 * s, 18 * s); g.stroke();
    g.fillStyle = b.c; g.beginPath(); g.arc(cx + 20 * s, cy + 18 * s, 6 * s, 0, 7); g.fill();
    g.fillStyle = ink(0.88); g.fillText(b.t, cx + 36 * s, cy + 25 * s);
    // lines
    g.font = mono(400, 30);
    b.l.forEach(([a, m], i) => {
      const y = y0 + (225 + i * 46) * s;
      g.fillStyle = ink(0.88); g.textAlign = "left"; g.fillText(a, P, y);
      g.textAlign = "right"; g.fillText(m + " m", W - P, y);
    });
    const yt = y0 + (225 + b.l.length * 46 + 14) * s;
    g.setLineDash([8 * s, 8 * s]); g.strokeStyle = ink(0.4); g.beginPath(); g.moveTo(P, yt); g.lineTo(W - P, yt); g.stroke(); g.setLineDash([]);
    g.fillStyle = ink(1); g.font = mono(700, 36); g.textAlign = "left"; g.fillText("Total", P, yt + 54 * s);
    g.textAlign = "right"; g.fillText(b.tot, W - P, yt + 54 * s); g.textAlign = "left";
    // barcode
    let x = P; const by = yt + 84 * s;
    while (x < W - P) { const w = (1 + Math.floor(r() * 4)) * 3 * s; if (r() > 0.38) { g.fillStyle = ink(0.9); g.fillRect(x, by, w, 58 * s); } x += w + 3 * s; }
    // read line
    const dark = C.id === "antique-gold";
    g.fillStyle = dark ? "#0b6b46" : "#4ade9a"; g.font = mono(700, 20); g.fillText("READ  0.98", P, by + 104 * s);
    g.strokeStyle = dark ? "rgba(11,107,70,.7)" : "rgba(74,222,154,.6)"; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(P + 190 * s, by + 97 * s); g.lineTo(W - P - 120 * s, by + 97 * s); g.stroke();
  });
  return cv;
}

/* ---------- The path the paper takes: straight runs and wraps round each roller ---------- */
const R = 0.47, GAP = 0.014, W = 2.0;
// Roller centres in (z, y), and which side of the paper each sits on (+1 left of travel, -1 right).
// The paper drops behind the first roller, curls under it, runs over the second, drops, and does the same again.
const ROLL = [
  { z: -1.05, y: 2.75, s: 1, kind: "chrome" },
  { z: -0.05, y: 1.85, s: -1, kind: "dark" },
  { z: 0.75, y: -0.85, s: 1, kind: "green" },
  { z: 1.75, y: -1.75, s: -1, kind: "chrome2" },
];
function buildPath() {
  const rr = R + GAP, pts = [];
  const perp = (t) => [-Math.sin(t), Math.cos(t)];
  // tangent direction between circle i and j
  const dirs = [];
  for (let i = 0; i < ROLL.length - 1; i++) {
    const a = ROLL[i], b = ROLL[i + 1], Dz = b.z - a.z, Dy = b.y - a.y, L = Math.hypot(Dz, Dy), phi = Math.atan2(Dy, Dz);
    dirs.push(a.s === b.s ? phi : phi - Math.asin(-(a.s - b.s) * rr / L));
  }
  const tin = [-Math.PI / 2, ...dirs], tout = [...dirs, -Math.PI / 2];
  const at = (c, t) => { const p = perp(t); return [c.z - c.s * rr * p[0], c.y - c.s * rr * p[1]]; };
  const first = at(ROLL[0], tin[0]); pts.push([first[0], 9, 0]);
  ROLL.forEach((c, i) => {
    const p0 = at(c, tin[i]), p1 = at(c, tout[i]);
    let a0 = Math.atan2(p0[1] - c.y, p0[0] - c.z), a1 = Math.atan2(p1[1] - c.y, p1[0] - c.z), sw;
    if (c.s > 0) { sw = a1 - a0; while (sw <= 0) sw += Math.PI * 2; } else { sw = a1 - a0; while (sw >= 0) sw -= Math.PI * 2; }
    const n = Math.max(8, Math.ceil(Math.abs(sw) * 26));
    for (let k = 0; k <= n; k++) { const a = a0 + sw * k / n; pts.push([c.z + rr * Math.cos(a), c.y + rr * Math.sin(a), 1]); }
    c.a0 = a0; c.sw = sw;
  });
  const last = pts[pts.length - 1]; pts.push([last[0], -9, 0]);
  // split long straight runs so the cloth can ripple along them
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.06));
    for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, k === n ? b[2] : 0]);
  }
  return out;
}



/* ---------- Page data (all sample) ---------- */
const FEATURES = [
  ["Rolls, lots and racks", "Every roll from a mill is kept with its lot, grade, meters and rack. Cut it, finish it or move it, and stock follows."],
  ["Bills the way mills send them", "Upload a packing list or type a hand-written bill roll by roll. Freight, GST and each supplier's rate by grade are worked out."],
  ["Profit, loss and cash", "Sales, the cost of cloth sold and running costs make a monthly profit and loss. Cash, UPI and bank balances and who owes whom sit beside it."],
  ["Amazon, Flipkart and Meesho", "Order and return reports come in with one upload. Each listing takes its meters off the right rack, and returns go back or get written off."],
  ["Customer queries by material", "WhatsApp, phone and marketplace queries are tied to the order and the cloth, so you can see which material keeps coming back."],
  ["Reports for the accountant", "Stock, GST registers, profit and loss and the cash book download as CSV for Excel or Tally."],
];
$("feat").innerHTML = FEATURES.map(([t, b], i) => `<div><em>${String(i + 1).padStart(2, "0")}</em><h3>${t}</h3><p>${b}</p></div>`).join("");
const ROLLS = [
  ["SWR100101", "SW2201-01", "LT26/0101", 62, 1, "R-06", "0411"], ["SWR100102", "SW2201-01", "LT26/0101", 58, 1, "R-06", "0411"],
  ["SWR100103", "SW2201-02", "LT26/0102", 75, 1, "R-06", "0411"], ["SWR100104", "SW3105-01", "LT26/0140", 110, 1, "R-06", "0411"],
  ["SWR100105", "SW3105-01", "LT26/0140", 96, 1, "R-06", "0411"], ["SWR100106", "SW3105-01", "LT26/0140", 41, 2, "R-06", "0411"],
  ["SWR100201", "SW2201-01", "LT26/0101", 18, 3, "R-07", "0412"], ["SWR100202", "SW2201-01", "LT26/0101", 22, 3, "R-07", "0412"],
  ["SWR100203", "SW3105-01", "LT26/0141", 33, 3, "R-07", "0412"], ["SWR100204", "SW3105-01", "LT26/0141", 27, 3, "R-07", "0412"],
];
const LEDGER = [
  ["Wholesale order", "18 Dec · 1:02 PM", "SALE", "#34d399", 24600], ["Amazon orders", "17 Dec · 6:40 PM", "ONLINE", "#f59e0b", 12950],
  ["Mill bill SWM26-27-0411", "16 Dec · 11:15 AM", "PURCHASE", "#818cf8", -41200], ["Shop rent", "12 Dec · 10:00 AM", "RENT", "#fb7185", -9000],
  ["Counter sales", "10 Dec · 4:25 PM", "SALE", "#34d399", 31800], ["Salaries", "7 Dec · 9:30 AM", "SALARY", "#a78bfa", -8000],
];
const NET = LEDGER.reduce((s, l) => s + l[4], 0);
const rowsEl = $("rows");
rowsEl.innerHTML = LEDGER.map(([w, d, t, c, v]) => `<div class="row"><i style="background:${c}"></i><span>${w}</span><span class="d">${d}</span><span class="t">${t}</span><span class="p">POSTED ✓</span><span class="v" style="color:${v < 0 ? "rgba(255,255,255,.5)" : "#fff"}">${v < 0 ? "−" : ""}${inr(v)}</span></div>`).join("");
const rowEls = [...rowsEl.children];
const HUB = [
  { k: "Amazon orders", b: "AM", c: "#f59e0b", note: "REPORT UPLOAD", x: 0.9, y: -0.95 },
  { k: "Flipkart orders", b: "FK", c: "#60a5fa", note: "REPORT UPLOAD", x: 1.25, y: -0.25 },
  { k: "Meesho orders", b: "ME", c: "#f472b6", note: "REPORT UPLOAD", x: 1.1, y: 0.55 },
  { k: "Returns", b: "RT", c: "#fb7185", note: "BACK TO RACK", x: 0.35, y: 0.95 },
  { k: "Customer queries", b: "CQ", c: "#a78bfa", note: "BY MATERIAL", x: -0.95, y: 0.7 },
  { k: "Tally and GST", b: "TG", c: "#34d399", note: "CSV ANY TIME", x: -1.05, y: -0.1 },
]

/* ---------- Renderer, scene and lights ---------- */
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); }
catch (e) { msg.textContent = "This browser could not start 3D, so the silk can't show here."; return () => {}; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 100);
const target = new THREE.Vector3(0.15, 0.35, 0.3);
const key = new THREE.DirectionalLight(0xffffff, 2.6); key.position.set(-5, 7, 7); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 7, bottom: -7, near: 1, far: 30 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4; scene.add(key);
const fill = new THREE.DirectionalLight(0xbcd2ff, 0.5); fill.position.set(6, 2, 6); scene.add(fill);
const rim = new THREE.DirectionalLight(0x34d399, 1.6); rim.position.set(4, 3, -6); scene.add(rim);
scene.add(new THREE.AmbientLight(0xffffff, 0.06));
const glint = new THREE.PointLight(0xfff2e6, 9, 9, 1.6); scene.add(glint);
const group = new THREE.Group(); scene.add(group);

/* ---------- The silk: one cloth that morphs between the roller path and a straight run ---------- */
const COLS = 24;
const pts = buildPath();
const ROWS = pts.length;
const S = []; { let s = 0; pts.forEach((p, i) => { if (i) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); S.push(s); }); }
const LTOT = S[ROWS - 1];
const touch = S.filter((_, i) => pts[i][2]);
const AMP0 = S.map((si) => { let d = 99; for (const t of touch) d = Math.min(d, Math.abs(t - si)); const k = Math.min(1, d / 1.1); return k * k * (3 - 2 * k); });
const STRAIGHT_Z = 0.2, TOPY = LTOT / 2;
const pos = new Float32Array(ROWS * (COLS + 1) * 3);
const silkGeo = new THREE.BufferGeometry();
{
  const uv = [], idx = [], TEXLEN = W * (768 / 1024) * BILLS.length;
  for (let i = 0; i < ROWS; i++) {
    for (let c = 0; c <= COLS; c++) uv.push(c / COLS, 1 - S[i] / TEXLEN);
    if (i) for (let c = 0; c < COLS; c++) { const a = (i - 1) * (COLS + 1) + c, b = a + 1, d = a + COLS + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
  }
  silkGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  silkGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  silkGeo.setIndex(idx);
}
const TEXLEN = W * (768 / 1024) * BILLS.length;
const BZ = new Float32Array(ROWS), BY = new Float32Array(ROWS);
function updateSilk(k, t, ripple) {
  for (let i = 0; i < ROWS; i++) { BZ[i] = lerp(pts[i][0], STRAIGHT_Z, k); BY[i] = lerp(pts[i][1], TOPY - S[i], k); }
  let j = 0;
  for (let i = 0; i < ROWS; i++) {
    const q = Math.min(i + 1, ROWS - 1), o = Math.max(i - 1, 0);
    const tz = BZ[q] - BZ[o], ty = BY[q] - BY[o], tl = Math.hypot(tz, ty) || 1, nz = ty / tl, ny = -tz / tl;
    const amp = ripple * lerp(AMP0[i], 0.75, k), si = S[i];
    for (let c = 0; c <= COLS; c++) {
      const u = c / COLS, x = (u - 0.5) * W;
      const w = amp * (0.075 * Math.sin(si * 2.3 - t * 1.1 + u * 1.6) + 0.022 * Math.sin(u * 9.0 + si * 1.7 + t * 0.8) + 0.02 * Math.pow(Math.abs(u - 0.5) * 2, 3) * Math.sin(si * 3.1 + t));
      pos[j++] = x; pos[j++] = BY[i] + ny * w; pos[j++] = BZ[i] + nz * w;
    }
  }
  silkGeo.attributes.position.needsUpdate = true; silkGeo.computeVertexNormals();
}
const clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 1000);
const silkMat = new THREE.MeshPhysicalMaterial({
  color: 0xffffff, roughness: 0.26, metalness: 0, side: THREE.DoubleSide,
  sheen: 1, sheenColor: new THREE.Color(0xa7a7ba), sheenRoughness: 0.22,
  specularIntensity: 1, specularColor: new THREE.Color(0xe2e2ee),
  anisotropy: 0.9, anisotropyRotation: Math.PI / 2, clearcoat: 0.25, clearcoatRoughness: 0.35,
  clippingPlanes: [clip], clipShadows: true,
});
const silk = new THREE.Mesh(silkGeo, silkMat); silk.castShadow = silk.receiveShadow = true; group.add(silk);

/* ---------- Rollers ---------- */
const mats = [];
const M = (o) => { const m = new THREE.MeshPhysicalMaterial({ transparent: true, ...o }); mats.push(m); return m; };
const chrome = M({ color: 0xe9ecef, metalness: 1, roughness: 0.16, clearcoat: 0.4, clearcoatRoughness: 0.2 });
const steel = M({ color: 0xc9ced3, metalness: 1, roughness: 0.28 });
const green = M({ color: 0x10b37a, metalness: 0.15, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 });
const black = M({ color: 0x0d0f11, metalness: 0.4, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.2 });
const peg = M({ color: 0x15181b, metalness: 0.7, roughness: 0.3 });
const LEN = W + 0.75, OFF = -0.28;
const rollers = new THREE.Group(); group.add(rollers);
const spinners = [];
ROLL.forEach((c) => {
  const body = c.kind === "green" ? green : c.kind === "dark" ? black : chrome;
  const ring = c.kind === "dark" ? green : c.kind === "green" ? steel : black;
  const node = new THREE.Group(); node.position.set(OFF, c.y, c.z);
  const spin = new THREE.Group(); node.add(spin);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, LEN, 96), body); cyl.rotation.z = Math.PI / 2; cyl.castShadow = cyl.receiveShadow = true; spin.add(cyl);
  for (const side of [-1, 1]) {
    const ex = side * LEN / 2;
    const r1 = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.9, R * 0.9, 0.03, 80), ring); r1.rotation.z = Math.PI / 2; r1.position.x = ex + side * 0.012; spin.add(r1);
    const r2 = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.05, 64), c.kind === "dark" ? black : steel); r2.rotation.z = Math.PI / 2; r2.position.x = ex + side * 0.03; spin.add(r2);
    const ax = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.2, R * 0.2, 0.32, 40), peg); ax.rotation.z = Math.PI / 2; ax.position.x = ex + side * 0.17; ax.castShadow = true; node.add(ax);
  }
  rollers.add(node); spinners.push({ spin, s: c.s, node, home: node.position.clone() });
});

/* ---------- The reader the silk runs under ---------- */
const SCAN_Y = 1.0;
const bm = [];
const BM = (o) => { const m = new THREE.MeshPhysicalMaterial({ transparent: true, ...o }); bm.push(m); return m; };
const boxBlack = BM({ color: 0x15181b, metalness: 0.3, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.18 });
const boxChrome = BM({ color: 0xe5e7eb, metalness: 1, roughness: 0.18 });
const glow = (op = 1) => { const m = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: op, toneMapped: false }); bm.push(m); m.userData.base = op; return m; };
const scanner = new THREE.Group(); scanner.position.set(0, SCAN_Y, STRAIGHT_Z); group.add(scanner);
{
  const body = new THREE.Mesh(new RoundedBoxGeometry(W + 0.75, 0.42, 0.78, 4, 0.1), boxBlack); body.castShadow = true; scanner.add(body);
  const line = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.045, 0.01), glow()); line.position.set(0, 0.06, 0.395); scanner.add(line);
  for (let d = 0; d < 3; d++) { const dot = new THREE.Mesh(new THREE.CircleGeometry(0.028, 16), glow(1 - d * 0.28)); dot.position.set(0.95 - d * 0.13, -0.1, 0.392); scanner.add(dot); }
  for (const side of [-1, 1]) { const foot = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.12, 0.42, 3, 0.04), boxChrome); foot.position.set(side * (W / 2 + 0.55), -0.1, 0.05); foot.castShadow = true; scanner.add(foot); }
}
// green tint on the silk the reader has passed over
const tintTex = (() => { const c = document.createElement("canvas"); c.width = 4; c.height = 256; const g = c.getContext("2d"); const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, "rgba(52,211,153,0.55)"); gr.addColorStop(0.35, "rgba(52,211,153,0.22)"); gr.addColorStop(1, "rgba(52,211,153,0)"); g.fillStyle = gr; g.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); return t; })();
const tintMat = new THREE.MeshBasicMaterial({ map: tintTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const tint = new THREE.Mesh(new THREE.PlaneGeometry(W, 4.2), tintMat); tint.position.set(0, SCAN_Y - 2.3, STRAIGHT_Z + 0.13); group.add(tint);

/* ---------- The box the silk feeds into ---------- */
const BOX_TOP = -0.7;
const hubBox = new THREE.Group(); hubBox.position.set(0, BOX_TOP - 0.75, STRAIGHT_Z); group.add(hubBox);
{
  const body = new THREE.Mesh(new RoundedBoxGeometry(W + 1.1, 1.5, 1.7, 5, 0.16), boxBlack); body.castShadow = body.receiveShadow = true; hubBox.add(body);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.02, 0.16), new THREE.MeshBasicMaterial({ color: 0x020303, transparent: true })); slot.position.set(0, 0.751, 0); hubBox.add(slot); bm.push(slot.material);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.03, 0.05), glow(0.9)); lip.position.set(0, 0.76, 0.2); hubBox.add(lip);
  const line = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.05, 0.01), glow()); line.position.set(0, 0.2, 0.856); hubBox.add(line);
  for (let d = 0; d < 4; d++) { const dot = new THREE.Mesh(new THREE.CircleGeometry(0.035, 16), glow(1 - d * 0.22)); dot.position.set(-0.3 + d * 0.17, -0.22, 0.853); hubBox.add(dot); }
  const base = new THREE.Mesh(new RoundedBoxGeometry(W + 1.6, 0.12, 2.1, 3, 0.04), boxChrome); base.position.set(0, -0.82, 0); base.receiveShadow = true; base.castShadow = true; hubBox.add(base);
}
const HUB_FRONT = new THREE.Vector3(0, BOX_TOP - 0.75 - 0.05, STRAIGHT_Z + 0.86);

/* ---------- Scene poses: each scene holds, then glides into the next ---------- */
// k: 0 roller path, 1 straight. ox/oy shift the picture on screen. rz/ry rotate, sc scales.
const DESK = [
  { k: 0, ox: -0.2, oy: 0, rz: 0, ry: 0, sc: 1, roll: 1, scan: 0, box: 0, tags: 1 },
  { k: 1, ox: -0.15, oy: 0.02, rz: -0.52, ry: 0.32, sc: 1.32, roll: 0, scan: 0, box: 0, tags: 0 },
  { k: 1, ox: 0.2, oy: 0, rz: 0, ry: 0.18, sc: 0.95, roll: 0, scan: 1, box: 0, tags: 0 },
  { k: 1, ox: -0.25, oy: 0.33, rz: -0.16, ry: 0.22, sc: 0.62, roll: 0, scan: 0, box: 0, tags: 0 },
  { k: 1, ox: -0.12, oy: 0.12, rz: 0, ry: 0.42, sc: 0.78, roll: 0, scan: 0, box: 1, tags: 0 },
  { k: 0, ox: 0.21, oy: 0, rz: 0, ry: 0, sc: 0.95, roll: 1, scan: 0, box: 0, tags: 0 },
];
const PHONE = [
  { k: 0, ox: 0.06, oy: -0.26, rz: 0, ry: 0, sc: 0.8, roll: 1, scan: 0, box: 0, tags: 0 },
  { k: 1, ox: 0, oy: -0.18, rz: -0.45, ry: 0.3, sc: 1.05, roll: 0, scan: 0, box: 0, tags: 0 },
  { k: 1, ox: 0, oy: -0.3, rz: 0, ry: 0.18, sc: 0.72, roll: 0, scan: 1, box: 0, tags: 0 },
  { k: 1, ox: 0, oy: 0.42, rz: -0.12, ry: 0.2, sc: 0.45, roll: 0, scan: 0, box: 0, tags: 0 },
  { k: 1, ox: 0, oy: -0.18, rz: 0, ry: 0.42, sc: 0.62, roll: 0, scan: 0, box: 1, tags: 0 },
  { k: 0, ox: 0.06, oy: -0.28, rz: 0, ry: 0, sc: 0.78, roll: 1, scan: 0, box: 0, tags: 0 },
];
const N = DESK.length;
function poseAt(p, set) {
  const i = Math.min(N - 1, Math.floor(p)), f = p - i;
  if (i >= N - 1) return set[N - 1];
  const e = ease(clamp((f - 0.6) / 0.4)), a = set[i], b = set[i + 1], o = {};
  for (const key in a) o[key] = lerp(a[key], b[key], e);
  return o;
}

/* ---------- Hero tags ---------- */
const fx = $("fx"), linesEl = $("lines");
const svgEl = (n, attrs) => { const e = document.createElementNS("http://www.w3.org/2000/svg", n); for (const k in attrs) e.setAttribute(k, attrs[k]); linesEl.appendChild(e); return e; };
const pointAt = (s) => { let i = 1; while (i < ROWS - 1 && S[i] < s) i++; const f = (s - S[i - 1]) / (S[i] - S[i - 1] || 1); return [lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)]; };
const TAGS = [
  { s: 4.6, x: W / 2, side: 1, html: '<i style="background:#3b82f6"></i>ROLL SWR100104 · 110 M <span>→ RACK R-06</span>' },
  { s: 10.2, x: -W / 2, side: -1, html: '<i style="background:#f97316"></i>GRADE 2 <span>· MILL RATE ₹84/M</span>' },
  { s: 12.9, x: -W / 2, side: -1, html: '<i style="background:#34d399"></i>BILL 0411 <span>· TOTAL MATCHED</span>' },
];
TAGS.forEach((t) => {
  const p = pointAt(t.s); t.local = new THREE.Vector3(t.x, p[1], p[0] + 0.03);
  t.el = document.createElement("div"); t.el.className = "chip"; t.el.innerHTML = t.html; fx.appendChild(t.el);
  t.line = svgEl("path", { fill: "none", stroke: "rgba(255,255,255,.28)", "stroke-width": "1" }); t.dot = svgEl("circle", { r: "3", fill: "#34d399" });
});
/* ---------- Marketplace nodes ---------- */
HUB.forEach((n) => {
  n.el = document.createElement("div"); n.el.className = "node"; n.el.innerHTML = `<b style="background:${n.c}">${n.b}</b><span>${n.k}<small>● ${n.note}</small></span>`; fx.appendChild(n.el);
  n.path = svgEl("path", { fill: "none", stroke: "rgba(255,255,255,.5)", "stroke-width": "1.2", pathLength: "100", "stroke-dasharray": "100", "stroke-dashoffset": "100" });
  n.dot = svgEl("circle", { r: "2.6", fill: "#34d399", opacity: "0" });
});

/* ---------- Scene words ---------- */
const scs = [...root.querySelectorAll(".sc")].map((el) => ({ el, k: +el.dataset.k }));
const ticks = [...$("ticks").children];
const jsonEl = $("json");
const esc = (v) => String(v);
function showRoll(n) {
  const r = ROLLS[Math.max(0, n - 1)], on = n > 0, v = (x, num) => on ? (num ? `<span class="n">${x}</span>` : `<span class="s">"${x}"</span>`) : '<span class="c">…</span>';
  jsonEl.innerHTML = `<span class="c">// packing_list_${r[6]}.xls · 0.8s</span>\n{\n  <span class="k">"mill"</span>: ${v("Sample Weaving Mills")},\n  <span class="k">"roll"</span>: ${v(r[0])},\n  <span class="k">"design"</span>: ${v(r[1])},\n  <span class="k">"lot"</span>: ${v(r[2])},\n  <span class="k">"meters"</span>: ${v(r[3].toFixed(2), 1)},\n  <span class="k">"grade"</span>: ${v(r[4], 1)},\n  <span class="k">"rack"</span>: ${v(r[5])},\n  <span class="k">"bill_total_matches"</span>: ${n >= 6 ? '<span class="n">true</span>' : '<span class="c">…</span>'}\n}`;
  const m = ROLLS.slice(0, n).reduce((s, x) => s + x[3], 0), bills = (n >= 6 ? 1 : 0) + (n >= 10 ? 1 : 0);
  $("matched").textContent = `MATCHED · ${n} OF ${ROLLS.length}`;
  $("cRolls").textContent = n;
  $("cMeters").textContent = m.toLocaleString("en-IN");
  $("cBills").textContent = `${bills} of 2`;
  $("cBillsBox").classList.toggle("ok", bills === 2);
}
showRoll(0);

/* ---------- Layout ---------- */
let vw = 0, vh = 0, mobile = false, storyTop = 0, storyLen = 1;
const story = $("story");
function resize() {
  vw = innerWidth; vh = innerHeight; mobile = vw < 820;
  story.style.height = `${N * (mobile ? 105 : 115)}vh`;
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh; camera.fov = mobile ? 36 : vw < 1200 ? 31 : 27; camera.updateProjectionMatrix();
  storyTop = story.offsetTop; storyLen = Math.max(1, story.offsetHeight - vh);
}
addEventListener("resize", resize); resize();
const onMove = (e) => { mx = e.clientX / vw - 0.5; my = e.clientY / vh - 0.5; };

let mx = 0, my = 0, cmx = 0, cmy = 0;
addEventListener("pointermove", onMove);

/* ---------- One loop drives everything ---------- */
const v3 = new THREE.Vector3(), up = new THREE.Vector3(), boxTop = new THREE.Vector3();
const bgGlow = root.querySelector("#bg i"), bar = $("progress"), fxEl = fx;
const GLOW = [[0.16, 0.02], [0.1, -0.05], [-0.2, 0.05], [0.18, 0.12], [0.05, 0.08], [-0.18, 0]];
let cur = 0, flow = 0, lastFlow = 0, last = performance.now(), shownRead = -1, shownMoney = -1, lastTick = -1, ready = false;
function frame(now) {
  if (stopped) return;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const raw = clamp((scrollY - storyTop) / storyLen) * (N - 1);
  cur += (raw - cur) * (reduce ? 1 : 1 - Math.exp(-dt * 7.5));
  if (Math.abs(raw - cur) < 0.0005) cur = raw;
  const p = cur, P = poseAt(p, mobile ? PHONE : DESK), t = now / 1000;

  // silk flow: a slow idle drift plus scroll
  flow = (reduce ? 0 : t * 0.16) + p * 2.4;
  const df = flow - lastFlow; lastFlow = flow;
  if (silkMat.map) silkMat.map.offset.y = flow / TEXLEN;
  updateSilk(P.k, t, reduce ? 0 : 1);
  spinners.forEach((sp, i) => {
    sp.spin.rotation.x += (sp.s > 0 ? -1 : 1) * df / R;
    sp.node.position.set(sp.home.x - (1 - P.roll) * (2.2 + i * 0.5), sp.home.y, sp.home.z);
    sp.node.scale.setScalar(0.6 + 0.4 * P.roll);
  });
  mats.forEach((m) => { m.opacity = P.roll; m.depthWrite = P.roll > 0.98; });
  rollers.visible = P.roll > 0.01;
  // reader and box
  scanner.visible = P.scan > 0.01; tint.visible = scanner.visible;
  scanner.scale.setScalar(0.85 + 0.15 * P.scan); tintMat.opacity = P.scan;
  hubBox.visible = P.box > 0.01; hubBox.scale.setScalar(0.85 + 0.15 * P.box); hubBox.position.y = BOX_TOP - 0.75 - (1 - P.box) * 0.8;
  const vis = Math.max(P.scan, P.box);
  bm.forEach((m) => { const base = m.userData.base ?? 1; m.opacity = base * vis; m.depthWrite = vis > 0.98; });
  // group pose
  group.scale.setScalar(P.sc);
  group.rotation.set(0, P.ry + (reduce ? 0 : Math.sin(t * 0.25) * 0.02), P.rz);
  camera.setViewOffset(vw, vh, vw * P.ox, vh * P.oy, vw, vh); // negative ox puts the silk right of centre, positive oy lifts it
  cmx += (mx - cmx) * (1 - Math.exp(-dt * 3)); cmy += (my - cmy) * (1 - Math.exp(-dt * 3));
  camera.position.set(-6.4 + cmx * 1.2, 5.2 - cmy * 0.8 + (reduce ? 0 : Math.sin(t * 0.4) * 0.05), 13.2);
  camera.lookAt(target);
  glint.position.set(-2.2 + Math.sin(t / 2.6) * 1.6, 1.0 + Math.sin(t / 3.7) * 2.2, 3.2);
  group.updateMatrixWorld(true);
  // clip the silk where it goes into the box
  if (P.box > 0.01) {
    up.set(0, 1, 0).transformDirection(group.matrixWorld);
    boxTop.set(0, hubBox.position.y + 0.74, STRAIGHT_Z).applyMatrix4(group.matrixWorld);
    clip.setFromNormalAndCoplanarPoint(up, boxTop);
  } else clip.constant = 1000, clip.normal.set(0, 1, 0);

  // fade the 3D out after the story
  const after = clamp((scrollY - (storyTop + storyLen)) / (vh * 0.6));
  canvas.style.opacity = String(1 - after); fxEl.style.opacity = String(1 - after);
  if (after < 1) renderer.render(scene, camera);

  // words: each fades in as its scene arrives and out as it leaves
  scs.forEach(({ el, k }) => {
    const a = k === 0 ? 1 : clamp((p - (k - 0.28)) / 0.24), b = k === N - 1 ? 1 : 1 - clamp((p - (k + 0.58)) / 0.2), o = Math.min(a, b);
    el.style.opacity = o.toFixed(3);
    el.style.transform = `translate3d(0, ${((1 - a) * 32 - (1 - b) * 32).toFixed(1)}px, 0)`;
    el.style.visibility = o < 0.01 ? "hidden" : "visible";
    el.querySelectorAll("a").forEach((x) => (x.style.pointerEvents = o > 0.5 ? "auto" : "none"));
  });
  const active = Math.round(clamp(p, 0, N - 1));
  if (active !== lastTick) { ticks.forEach((tk, i) => tk.classList.toggle("on", i === active)); lastTick = active; }
  bar.style.transform = `scaleX(${(p / (N - 1)).toFixed(4)})`;
  const g = poseAt(p, GLOW.map(([x, y]) => ({ x, y })));
  bgGlow.style.transform = `translate3d(${(g.x * vw).toFixed(0)}px, ${(g.y * vh).toFixed(0)}px, 0)`;

  // reading: rolls light up as the silk passes the reader
  const read = Math.round(clamp((p - 1.65) / 0.9) * ROLLS.length);
  if (read !== shownRead) { showRoll(read); shownRead = read; }
  // ledger rows and total
  const money = clamp((p - 2.7) / 0.85);
  if (Math.abs(money - shownMoney) > 0.004) {
    shownMoney = money;
    rowEls.forEach((r, i) => { const on = clamp(money * (LEDGER.length + 0.6) - i); r.style.opacity = (0.12 + on * 0.88).toFixed(3); r.style.transform = `translateX(${((1 - on) * 12).toFixed(1)}px)`; r.querySelector(".p").style.opacity = on > 0.95 ? 1 : 0; });
    $("net").textContent = inr(NET * money);
  }

  // hero tags follow the silk
  let fade = clamp(P.tags) * (1 - after);
  TAGS.forEach((tg) => {
    v3.copy(tg.local).applyMatrix4(group.matrixWorld).project(camera);
    const x = (v3.x * 0.5 + 0.5) * vw, y = (-v3.y * 0.5 + 0.5) * vh, w = tg.el.offsetWidth, h = tg.el.offsetHeight;
    const cx = tg.side > 0 ? x + 70 : x - 70 - w;
    tg.el.style.transform = `translate3d(${cx.toFixed(1)}px, ${(y - h / 2).toFixed(1)}px, 0)`;
    tg.el.style.opacity = ready ? fade.toFixed(3) : 0;
    tg.line.setAttribute("d", `M${x.toFixed(1)} ${y.toFixed(1)} L${(tg.side > 0 ? cx : cx + w).toFixed(1)} ${y.toFixed(1)}`);
    tg.line.setAttribute("opacity", fade.toFixed(3)); tg.dot.setAttribute("cx", x.toFixed(1)); tg.dot.setAttribute("cy", y.toFixed(1)); tg.dot.setAttribute("opacity", fade.toFixed(3));
  });
  // marketplace lines grow out of the box front
  v3.copy(HUB_FRONT); v3.y = hubBox.position.y - 0.05; v3.applyMatrix4(group.matrixWorld).project(camera);
  const fx0 = (v3.x * 0.5 + 0.5) * vw, fy0 = (-v3.y * 0.5 + 0.5) * vh, sz = Math.min(vw / 1440, vh / 900) * (mobile ? 1.15 : 1) * 300;
  const hubDraw = clamp((p - 3.55) / 0.55), hubOut = 1 - clamp((p - 4.58) / 0.2);
  HUB.forEach((n, j) => {
    const drawn = clamp(hubDraw * (HUB.length + 1) - j) * hubOut * (1 - after);
    const nx = fx0 + n.x * sz * (mobile ? 0.9 : 1.15), ny = fy0 + n.y * sz;
    n.path.setAttribute("d", `M${fx0.toFixed(1)} ${fy0.toFixed(1)} C ${((fx0 + nx) / 2).toFixed(1)} ${fy0.toFixed(1)}, ${((fx0 + nx) / 2).toFixed(1)} ${ny.toFixed(1)}, ${nx.toFixed(1)} ${ny.toFixed(1)}`);
    n.path.setAttribute("stroke-dashoffset", (100 - drawn * 100).toFixed(1)); n.path.setAttribute("opacity", Math.min(1, drawn * 3).toFixed(3));
    n.dot.setAttribute("cx", ((fx0 + nx) / 2).toFixed(1)); n.dot.setAttribute("cy", ((fy0 + ny) / 2).toFixed(1)); n.dot.setAttribute("opacity", drawn.toFixed(3));
    const on = clamp(drawn * 1.6 - 0.6), w = n.el.offsetWidth, h = n.el.offsetHeight;
    n.el.style.opacity = on.toFixed(3);
    n.el.style.transform = `translate3d(${(nx - w / 2).toFixed(1)}px, ${(ny - h / 2 + (1 - on) * 10).toFixed(1)}px, 0)`;
  });
  raf = requestAnimationFrame(frame);
}

(async () => {
  try { await Promise.all([document.fonts.load('700 40px "JetBrains Mono"'), document.fonts.load('400 30px "JetBrains Mono"')]); } catch {}
  const C = SILKS.find((c) => c.id === "midnight-black");
  const scale = renderer.capabilities.maxTextureSize >= 8192 ? 1 : 0.5;
  const tex = new THREE.CanvasTexture(drawPaper(scale, C));
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); tex.minFilter = THREE.LinearMipmapLinearFilter;
  silkMat.map = tex;
  if (stopped) { tex.dispose(); return; }
  silkMat.needsUpdate = true;
  msg.remove(); ready = true;
})();
raf = requestAnimationFrame(frame);

return () => {
  stopped = true; cancelAnimationFrame(raf);
  root.querySelectorAll("#fx .chip, #fx .node").forEach((e) => e.remove()); $("lines").replaceChildren();
  removeEventListener("resize", resize); removeEventListener("pointermove", onMove);
  silkMat.map?.dispose(); pmrem.dispose(); renderer.dispose();
};

}
