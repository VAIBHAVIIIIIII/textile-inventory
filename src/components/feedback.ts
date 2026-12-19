"use client";
/** A short beep and buzz on every scan: high and quick for done, low and long for a problem. */
let ctx: AudioContext | null = null;

export function beep(kind: "ok" | "error" | "warn") {
  try {
    ctx = ctx ?? new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    const tones = kind === "ok" ? [[1046, 0.09]] : kind === "warn" ? [[660, 0.15], [660, 0.15]] : [[220, 0.35]];
    let t = ctx.currentTime;
    for (const [f, d] of tones) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = kind === "error" ? "square" : "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + d);
      t += d + 0.06;
    }
  } catch {
    /* no sound available */
  }
  try {
    navigator.vibrate?.(kind === "ok" ? 60 : kind === "warn" ? [80, 60, 80] : [250, 80, 250]);
  } catch {
    /* no vibration */
  }
}
