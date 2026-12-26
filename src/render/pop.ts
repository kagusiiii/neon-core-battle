import type { RGB } from './sprites';

type G = CanvasRenderingContext2D;
/** 0 ふつう / 1 まばたき / 2 よろこび / 3 あせり */
export type Mood = 0 | 1 | 2 | 3;
export const POP: RGB[] = [[86, 164, 255], [58, 210, 222], [178, 132, 255], [255, 128, 184], [255, 200, 48], [118, 214, 92]];
export const POP_SKINS = new Set(['jelly', 'animal', 'candy', 'donut']);
export const FACED = new Set(['jelly', 'animal', 'donut']);
const INK = '#4a2468';
const css = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;
const W: RGB = [255, 255, 255], D: RGB = [84, 30, 120];
export function round(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
const oval = (g: G, x: number, y: number, a: number, b: number, col: string, ro = 0) => { g.fillStyle = col; g.beginPath(); g.ellipse(x, y, a, b, ro, 0, 7); g.fill(); };

/** 顔。sは顔の基準サイズ */
export function face(g: G, x: number, y: number, s: number, mood: Mood, mouth = true) {
  const e = s * 0.2, r = s * 0.062;
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = s * 0.05;
  for (const d of [-1, 1]) {
    const X = x + d * e;
    if (mood === 1) { g.beginPath(); g.arc(X, y - r * 0.3, r, 0.2, Math.PI - 0.2); g.stroke(); }
    else if (mood === 2) { g.beginPath(); g.arc(X, y + r * 0.5, r * 1.1, Math.PI + 0.15, -0.15); g.stroke(); }
    else { oval(g, X, y, r, r * 1.3, INK); oval(g, X - r * 0.3, y - r * 0.5, r * 0.42, r * 0.42, '#fff'); if (mood === 3) { g.beginPath(); g.moveTo(X - d * r * 1.3, y - r * 2.5); g.lineTo(X + d * r * 1.1, y - r * 1.8); g.stroke(); } }
    oval(g, x + d * s * 0.31, y + s * 0.1, s * 0.06, s * 0.038, 'rgba(255,90,130,.55)');
  }
  if (!mouth) return;
  g.beginPath(); g.lineWidth = s * 0.042;
  if (mood === 2) { g.arc(x, y + s * 0.07, s * 0.09, 0, Math.PI); g.closePath(); g.fillStyle = '#c23a66'; g.fill(); g.stroke(); }
  else if (mood === 3) { g.moveTo(x - s * 0.09, y + s * 0.14); g.quadraticCurveTo(x - s * 0.045, y + s * 0.07, x, y + s * 0.13); g.quadraticCurveTo(x + s * 0.045, y + s * 0.19, x + s * 0.09, y + s * 0.12); g.stroke(); }
  else { g.arc(x, y + s * 0.07, s * 0.06, 0.25, Math.PI - 0.25); g.stroke(); }
}
function body(g: G, s: number, c: RGB, top = 0.04, r = 0.3) {
  const m = s * 0.04, y = s * top, h = s * 0.96 - y;
  round(g, m, y, s - 2 * m, h, s * r); g.fillStyle = css(mix(c, D, 0.38)); g.fill();
  round(g, m, y, s - 2 * m, h - s * 0.07, s * r);
  const f = g.createLinearGradient(0, y, 0, y + h); f.addColorStop(0, css(mix(c, W, 0.42))); f.addColorStop(0.55, css(c)); f.addColorStop(1, css(mix(c, D, 0.06))); g.fillStyle = f; g.fill();
}
const gloss = (g: G, s: number, y = 0.15) => { oval(g, s * 0.27, s * y, s * 0.13, s * 0.05, 'rgba(255,255,255,.85)', -0.25); oval(g, s * 0.45, s * (y - 0.025), s * 0.035, s * 0.03, 'rgba(255,255,255,.85)'); };

function animal(g: G, s: number, i: number, c: RGB, mood: Mood) {
  const dk = css(mix(c, D, 0.3)), lt = css(mix(c, W, 0.72)), ear = (x: number, y: number, a: number, b: number, ro: number, inn = lt) => { oval(g, x * s, y * s, a * s, b * s, css(c), ro); oval(g, x * s, y * s, a * s * 0.55, b * s * 0.62, inn, ro); };
  const tri = (x0: number, x1: number, x2: number, y0: number, k: string, sh = 0) => { g.fillStyle = k; g.beginPath(); g.moveTo(x0 * s, (y0 + 0.24) * s); g.lineTo(x1 * s, (y0 + sh) * s); g.lineTo(x2 * s, (y0 + 0.24) * s); g.fill(); };
  if (i === 1) { ear(0.2, 0.18, 0.15, 0.15, 0); ear(0.8, 0.18, 0.15, 0.15, 0); }                                   // くま
  if (i === 2) { tri(0.07, 0.14, 0.44, 0.02, css(c)); tri(0.56, 0.86, 0.93, 0.02, css(c)); tri(0.14, 0.19, 0.34, 0.02, lt, 0.09); tri(0.66, 0.81, 0.86, 0.02, lt, 0.09); } // ねこ
  if (i === 3) { ear(0.31, 0.17, 0.09, 0.17, -0.12, '#fff'); ear(0.69, 0.17, 0.09, 0.17, 0.12, '#fff'); }          // うさぎ
  if (i === 5) for (const x of [0.26, 0.74]) { oval(g, x * s, 0.18 * s, 0.15 * s, 0.15 * s, css(c)); }              // かえる
  if (i === 4) { g.strokeStyle = dk; g.lineCap = 'round'; g.lineWidth = s * 0.05; for (const d of [-1, 0, 1]) { g.beginPath(); g.moveTo(s * 0.5, s * 0.16); g.lineTo(s * (0.5 + d * 0.1), s * (0.05 + Math.abs(d) * 0.02)); g.stroke(); } } // ひよこ
  body(g, s, c, i === 0 ? 0.06 : 0.14, 0.34);
  const y = s * 0.5;
  if (i === 0) { oval(g, s * 0.36, s * 0.53, s * 0.22, s * 0.25, '#fff'); oval(g, s * 0.64, s * 0.53, s * 0.22, s * 0.25, '#fff'); oval(g, s * 0.5, s * 0.66, s * 0.27, s * 0.16, '#fff'); } // ペンギン
  if (i === 1) oval(g, s * 0.5, s * 0.64, s * 0.17, s * 0.13, '#fff');
  if (i === 5) { for (const x of [0.26, 0.74]) { oval(g, x * s, 0.2 * s, 0.09 * s, 0.09 * s, '#fff'); if (mood === 1 || mood === 2) { g.strokeStyle = INK; g.lineWidth = s * 0.045; g.beginPath(); g.arc(x * s, 0.2 * s, s * 0.05, mood === 1 ? 0 : Math.PI, mood === 1 ? Math.PI : 0); g.stroke(); } else oval(g, x * s, 0.21 * s, 0.05 * s, 0.055 * s, INK); } g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = s * 0.045; g.beginPath(); if (mood === 3) g.arc(s * 0.5, s * 0.72, s * 0.13, Math.PI + 0.4, -0.4); else g.arc(s * 0.5, s * 0.5, s * 0.17, 0.3, Math.PI - 0.3); g.stroke(); for (const d of [-1, 1]) oval(g, s * (0.5 + d * 0.3), s * 0.55, s * 0.06, s * 0.04, 'rgba(255,90,130,.55)'); return; }
  const beak = i === 0 || i === 4; face(g, s * 0.5, y, s * 0.95, mood, !beak);
  if (beak) { g.fillStyle = '#ff9431'; g.beginPath(); g.moveTo(s * 0.41, s * 0.56); g.quadraticCurveTo(s * 0.5, s * 0.5, s * 0.59, s * 0.56); g.lineTo(s * 0.5, s * (mood === 2 ? 0.71 : 0.66)); g.fill(); }
  if (i === 1 || i === 2 || i === 3) oval(g, s * 0.5, s * 0.555, s * 0.04, s * 0.028, i === 1 ? INK : '#e0527f');
  if (i === 2) { g.strokeStyle = dk; g.lineWidth = s * 0.022; g.beginPath(); for (const d of [-1, 1]) for (const k of [0, 1]) { g.moveTo(s * (0.5 + d * 0.33), s * (0.6 + k * 0.07)); g.lineTo(s * (0.5 + d * 0.44), s * (0.58 + k * 0.09)); } g.stroke(); }
}
function candy(g: G, s: number, c: RGB) {
  body(g, s, c, 0.04, 0.36); g.save(); round(g, s * 0.04, s * 0.04, s * 0.92, s * 0.85, s * 0.36); g.clip();
  g.strokeStyle = 'rgba(255,255,255,.62)'; g.lineWidth = s * 0.12; for (let k = -1; k < 5; k++) { g.beginPath(); g.moveTo(s * (k * 0.32 - 0.1), s); g.quadraticCurveTo(s * (k * 0.32 + 0.12), s * 0.5, s * (k * 0.32 + 0.42), 0); g.stroke(); }
  g.restore(); gloss(g, s, 0.17);
}
function donut(g: G, s: number, c: RGB, mood: Mood) {
  body(g, s, [236, 178, 108], 0.04, 0.4);
  g.fillStyle = css(mix(c, W, 0.12)); g.beginPath();
  for (let k = 0; k <= 40; k++) { const a = (k / 40) * Math.PI * 2, r = s * (0.37 + 0.022 * Math.sin(a * 7)); g.lineTo(s * 0.5 + Math.cos(a) * r * 1.06, s * 0.47 + Math.sin(a) * r); } g.fill();
  const sp = ['#fff', '#ffe14d', '#ff6fa8', '#5ad1ff']; g.lineCap = 'round'; g.lineWidth = s * 0.04;
  [[0.27, 0.27, 0.5], [0.44, 0.17, 0], [0.62, 0.2, 1], [0.77, 0.32, -0.6], [0.2, 0.62, 1.2], [0.35, 0.76, 0.2], [0.63, 0.77, -0.5], [0.8, 0.62, 1.5]].forEach(([x, y, a], i) => { g.strokeStyle = sp[i % 4]; g.beginPath(); g.moveTo(x * s, y * s); g.lineTo((x + Math.cos(a) * 0.05) * s, (y + Math.sin(a) * 0.05) * s); g.stroke(); });
  face(g, s * 0.5, s * 0.46, s * 0.86, mood);
}
export function paintPop(g: G, s: number, c: number, skin: string, mood: Mood) {
  const col = POP[c];
  if (skin === 'animal') animal(g, s, c, col, mood);
  else if (skin === 'candy') candy(g, s, col);
  else if (skin === 'donut') donut(g, s, col, mood);
  else { body(g, s, col); oval(g, s * 0.5, s * 0.75, s * 0.33, s * 0.1, 'rgba(255,255,255,.2)'); gloss(g, s); face(g, s * 0.5, s * 0.5, s, mood); }
}
/** 侵食：ちいさな角の、いじわるオバケ */
export function paintErodePop(g: G, s: number) {
  g.fillStyle = '#5a0f2c'; for (const d of [-1, 1]) { g.beginPath(); g.moveTo(s * (0.5 + d * 0.12), s * 0.22); g.lineTo(s * (0.5 + d * 0.38), s * 0.01); g.lineTo(s * (0.5 + d * 0.42), s * 0.32); g.fill(); }
  const f = g.createLinearGradient(0, s * 0.1, 0, s); f.addColorStop(0, '#8a1c3e'); f.addColorStop(1, '#2c0718');
  g.fillStyle = f; g.beginPath(); g.moveTo(s * 0.04, s * 0.92); g.lineTo(s * 0.04, s * 0.45); g.quadraticCurveTo(s * 0.06, s * 0.12, s * 0.5, s * 0.12); g.quadraticCurveTo(s * 0.94, s * 0.12, s * 0.96, s * 0.45); g.lineTo(s * 0.96, s * 0.92);
  for (let k = 0; k < 4; k++) g.quadraticCurveTo(s * (0.96 - k * 0.23 - 0.06), s * (k % 2 ? 1.02 : 0.8), s * (0.96 - (k + 1) * 0.23), s * 0.92); g.fill();
  for (const d of [-1, 1]) { g.fillStyle = '#ffdf4d'; g.beginPath(); g.moveTo(s * (0.5 + d * 0.36), s * 0.34); g.lineTo(s * (0.5 + d * 0.08), s * 0.48); g.quadraticCurveTo(s * (0.5 + d * 0.22), s * 0.64, s * (0.5 + d * 0.34), s * 0.5); g.fill(); oval(g, s * (0.5 + d * 0.21), s * 0.49, s * 0.04, s * 0.05, '#2c0718'); }
  g.fillStyle = '#ff5a7d'; g.beginPath(); g.arc(s * 0.5, s * 0.66, s * 0.15, 0, Math.PI); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(s * 0.4, s * 0.66); g.lineTo(s * 0.44, s * 0.73); g.lineTo(s * 0.48, s * 0.66); g.fill();
}
/** 呪い：ねむる石 */
export function paintCursePop(g: G, s: number, cracked: boolean) {
  body(g, s, [142, 134, 168], 0.05, 0.22); g.strokeStyle = INK; g.lineCap = 'round'; g.lineWidth = s * 0.055;
  for (const d of [-1, 1]) { const x = s * (0.5 + d * 0.2), r = s * 0.065, y = s * 0.42; g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); }
  g.beginPath(); g.moveTo(s * 0.32, s * 0.66); for (let k = 1; k <= 6; k++) g.lineTo(s * (0.32 + k * 0.06), s * (k % 2 ? 0.61 : 0.67)); g.stroke();
  if (cracked) { g.strokeStyle = '#fff'; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(s * 0.62, s * 0.05); g.lineTo(s * 0.52, s * 0.24); g.lineTo(s * 0.7, s * 0.36); g.moveTo(s * 0.08, s * 0.6); g.lineTo(s * 0.26, s * 0.72); g.lineTo(s * 0.22, s * 0.94); g.stroke(); }
}
export function star(g: G, x: number, y: number, r: number, a: number, n = 5, k = 0.5) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const q = i % 2 ? r * k : r, t = a + (i * Math.PI) / n; g.lineTo(x + Math.cos(t) * q, y + Math.sin(t) * q); } g.closePath(); g.fill(); }
export function heart(g: G, x: number, y: number, r: number) { g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.8, y - r * 1.3, x, y - r * 0.45); g.bezierCurveTo(x + r * 0.8, y - r * 1.3, x + r * 1.7, y - r * 0.2, x, y + r); g.fill(); }

/** ホーム画面の主役。ばんそうこうを貼った、ゼリーのコア */
export function drawMascot(g: G, cx: number, cy: number, r: number, t: number) {
  const beat = Math.sin(t * 2.6), R = r * 0.74, sx = 1 + beat * 0.035, sy = 1 - beat * 0.035, y0 = cy + Math.sin(t * 1.3) * r * 0.04;
  g.save(); g.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 14; k++) { const a = t * 0.12 + (k * Math.PI) / 7; g.beginPath(); g.moveTo(cx, y0); g.arc(cx, y0, r * 1.28, a, a + Math.PI / 14); g.fill(); }
  oval(g, cx, cy + r * 1.0, R * 0.8, r * 0.07, 'rgba(110,50,140,.2)');
  const pal: RGB[] = [[255, 96, 160], [255, 200, 48], [58, 210, 222], [178, 132, 255], [118, 214, 92]];
  for (let k = 0; k < 10; k++) { const a = t * 0.35 + k * 0.628, d = r * (1.12 + 0.07 * Math.sin(t * 2 + k)); g.fillStyle = css(pal[k % 5]); const x = cx + Math.cos(a) * d, y = y0 + Math.sin(a) * d * 0.92, q = r * 0.075; if (k % 3 === 0) heart(g, x, y, q); else if (k % 3 === 1) star(g, x, y, q * 1.2, a); else oval(g, x, y, q * 0.7, q * 0.7, css(pal[k % 5])); }
  g.translate(cx, y0); g.scale(sx, sy);
  const hex = (q: number, dy = 0) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3 + Math.PI / 6, b = a + Math.PI / 3, X = Math.cos(a) * q, Y = Math.sin(a) * q + dy, X2 = Math.cos(b) * q, Y2 = Math.sin(b) * q + dy; if (!k) g.moveTo((X + Math.cos(a - Math.PI / 3) * q) / 2, (Y + Math.sin(a - Math.PI / 3) * q + dy) / 2); g.arcTo(X, Y, (X + X2) / 2, (Y + Y2) / 2, q * 0.42); } g.closePath(); };
  hex(R * 1.05, R * 0.07); g.fillStyle = '#c03f92'; g.fill(); hex(R);
  const f = g.createLinearGradient(-R * 0.6, -R, R * 0.5, R); f.addColorStop(0, '#ffd1ea'); f.addColorStop(0.4, '#ff8fc6'); f.addColorStop(0.75, '#c58cff'); f.addColorStop(1, '#7fb4ff'); g.fillStyle = f; g.fill();
  oval(g, -R * 0.36, -R * 0.6, R * 0.2, R * 0.075, 'rgba(255,255,255,.9)', -0.5); oval(g, -R * 0.08, -R * 0.74, R * 0.06, R * 0.045, 'rgba(255,255,255,.9)');
  const cyc = t % 6; face(g, 0, R * 0.02, R * 1.35, cyc > 5.86 ? 1 : cyc > 3.2 && cyc < 4.4 ? 2 : 0);
  g.translate(R * 0.5, -R * 0.42); g.rotate(0.6); round(g, -R * 0.25, -R * 0.085, R * 0.5, R * 0.17, R * 0.08); g.fillStyle = '#ffe3b8'; g.fill(); g.fillStyle = '#f3bd84'; g.fillRect(-R * 0.08, -R * 0.085, R * 0.16, R * 0.17); g.restore();
}
