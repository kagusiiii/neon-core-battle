import type { Kind } from '../game/types';
import { FACED, paintCursePop, paintErodePop, paintPop, POP, POP_SKINS, type Mood } from './pop';

export type RGB = [number, number, number];
/** 赤は侵食だけの色。手持ちブロックには使わない */
export const PALETTE: RGB[] = [[43, 124, 255], [24, 214, 255], [140, 74, 255], [255, 62, 205], [255, 184, 40], [38, 240, 170]];
export const rgb = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;
const W: RGB = [255, 255, 255], K: RGB = [4, 6, 18];

export function canvas(w: number, h: number) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
type G = CanvasRenderingContext2D;
const poly = (g: G, p: number[][]) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const rr = (g: G, x: number, y: number, w: number, h: number, r: number) => {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
};

function crystal(g: G, s: number, c: RGB, gold = false) {
  const m = s * 0.035, b = s * 0.2, a = m, z = s - m, i = m + b, j = s - m - b;
  g.save(); rr(g, a, a, z - a, z - a, s * 0.13); g.clip();
  const edge = gold ? ([255, 196, 84] as RGB) : c;
  const face = (p: number[][], col: RGB) => { poly(g, p); g.fillStyle = rgb(col); g.fill(); };
  face([[a, a], [z, a], [j, i], [i, i]], mix(edge, W, 0.62));
  face([[a, a], [i, i], [i, j], [a, z]], mix(edge, W, 0.24));
  face([[z, a], [z, z], [j, j], [j, i]], mix(edge, K, 0.34));
  face([[a, z], [i, j], [j, j], [z, z]], mix(edge, K, 0.6));
  const f = g.createLinearGradient(i, i, j, j);
  if (gold) { f.addColorStop(0, rgb(mix(c, K, 0.35))); f.addColorStop(1, rgb(mix(c, K, 0.82))); }
  else { f.addColorStop(0, rgb(mix(c, W, 0.2))); f.addColorStop(0.5, rgb(c)); f.addColorStop(1, rgb(mix(c, K, 0.42))); }
  g.fillStyle = f; g.fillRect(i, i, j - i, j - i);
  // 内部で光が屈折して見える面
  poly(g, [[i, i], [i + (j - i) * 0.62, i], [i, i + (j - i) * 0.62]]); g.fillStyle = 'rgba(255,255,255,.2)'; g.fill();
  poly(g, [[j, j], [j, i + (j - i) * 0.55], [i + (j - i) * 0.55, j]]); g.fillStyle = 'rgba(255,255,255,.09)'; g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = Math.max(1, s * 0.022); g.lineCap = 'round';
  g.beginPath(); g.moveTo(a + s * 0.12, a + s * 0.055); g.lineTo(z - s * 0.3, a + s * 0.055); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(a + s * 0.15, a + s * 0.15, s * 0.032, 0, 7); g.fill();
}
function plasma(g: G, s: number, c: RGB) {
  const m = s * 0.05;
  rr(g, m, m, s - 2 * m, s - 2 * m, s * 0.3);
  const f = g.createRadialGradient(s * 0.42, s * 0.36, s * 0.03, s / 2, s / 2, s * 0.62);
  f.addColorStop(0, '#fff'); f.addColorStop(0.22, rgb(mix(c, W, 0.55))); f.addColorStop(0.6, rgb(c)); f.addColorStop(1, rgb(mix(c, K, 0.6)));
  g.fillStyle = f; g.fill(); g.strokeStyle = rgb(mix(c, W, 0.5)); g.lineWidth = s * 0.035; g.stroke();
}
function circuit(g: G, s: number, c: RGB) {
  const m = s * 0.04;
  rr(g, m, m, s - 2 * m, s - 2 * m, s * 0.08);
  const f = g.createLinearGradient(0, 0, s, s); f.addColorStop(0, rgb(mix(c, K, 0.45))); f.addColorStop(1, rgb(mix(c, K, 0.78)));
  g.fillStyle = f; g.fill(); g.strokeStyle = rgb(c); g.lineWidth = s * 0.05; g.stroke();
  g.strokeStyle = rgb(mix(c, W, 0.45)); g.lineWidth = s * 0.03;
  const L = (p: number[][]) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s))); g.stroke(); };
  L([[0.5, 0.06], [0.5, 0.33]]); L([[0.5, 0.67], [0.5, 0.94]]); L([[0.06, 0.32], [0.2, 0.32], [0.33, 0.45]]); L([[0.94, 0.68], [0.8, 0.68], [0.67, 0.55]]);
  g.fillStyle = rgb(mix(c, W, 0.25)); g.fillRect(s * 0.33, s * 0.33, s * 0.34, s * 0.34); g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(s * 0.42, s * 0.42, s * 0.16, s * 0.16);
}
function holo(g: G, s: number, c: RGB) {
  const m = s * 0.07;
  g.fillStyle = rgb(c, 0.24); g.fillRect(m, m, s - 2 * m, s - 2 * m);
  g.fillStyle = rgb(mix(c, W, 0.3), 0.3); for (let y = m; y < s - m; y += Math.max(2, s * 0.09)) g.fillRect(m, y, s - 2 * m, Math.max(1, s * 0.03));
  g.strokeStyle = rgb(mix(c, W, 0.35)); g.lineWidth = s * 0.045; g.strokeRect(m, m, s - 2 * m, s - 2 * m);
  g.lineWidth = s * 0.025; g.strokeRect(s * 0.27, s * 0.27, s * 0.46, s * 0.46);
  g.beginPath(); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { g.moveTo(m + x * (s - 2 * m), m + y * (s - 2 * m)); g.lineTo(s * 0.27 + x * s * 0.46, s * 0.27 + y * s * 0.46); } g.stroke();
}

export function paintBlock(g: G, s: number, c: number, skin: string, mood: Mood = 0) {
  if (POP_SKINS.has(skin)) return paintPop(g, s, c, skin, mood);
  const col = PALETTE[c];
  if (skin === 'plasma') plasma(g, s, col);
  else if (skin === 'circuit') circuit(g, s, col);
  else if (skin === 'holo') holo(g, s, col);
  else if (skin === 'royal') crystal(g, s, col, true);
  else if (skin === 'aurora') {
    crystal(g, s, col);
    g.save(); rr(g, s * 0.035, s * 0.035, s * 0.93, s * 0.93, s * 0.13); g.clip(); g.globalCompositeOperation = 'overlay';
    const f = g.createLinearGradient(0, s, s, 0); ['#ff3ecd', '#ffb828', '#26f0aa', '#18d6ff', '#8c4aff'].forEach((h, i) => f.addColorStop(i / 4, h));
    g.fillStyle = f; g.fillRect(0, 0, s, s); g.restore();
  } else crystal(g, s, col);
}

/** 侵食：ひび割れた赤黒い殻と、奥で光る芯 */
function paintErode(g: G, s: number) {
  const m = s * 0.03;
  rr(g, m, m, s - 2 * m, s - 2 * m, s * 0.1);
  const f = g.createRadialGradient(s * 0.5, s * 0.55, s * 0.05, s / 2, s / 2, s * 0.7);
  f.addColorStop(0, '#8d0f1c'); f.addColorStop(0.45, '#3a0710'); f.addColorStop(1, '#0d0306'); g.fillStyle = f; g.fill();
  g.strokeStyle = '#a3162a'; g.lineWidth = s * 0.03; g.stroke();
  const cr = [[[0.08, 0.2], [0.3, 0.34], [0.48, 0.5], [0.44, 0.74], [0.6, 0.94]], [[0.48, 0.5], [0.7, 0.42], [0.95, 0.52]], [[0.3, 0.34], [0.42, 0.14], [0.62, 0.05]], [[0.44, 0.74], [0.22, 0.8], [0.08, 0.72]], [[0.7, 0.42], [0.82, 0.22]]];
  for (const [w, col] of [[0.09, 'rgba(255,30,50,.35)'], [0.04, '#ff3b46'], [0.014, '#ffd0a8']] as [number, string][]) {
    g.strokeStyle = col; g.lineWidth = s * w; g.lineJoin = 'round';
    for (const l of cr) { g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s))); g.stroke(); }
  }
}
function paintCurse(g: G, s: number, cracked: boolean) {
  const m = s * 0.03, k = s * 0.24;
  poly(g, [[k, m], [s - k, m], [s - m, k], [s - m, s - k], [s - k, s - m], [k, s - m], [m, s - k], [m, k]]);
  const f = g.createLinearGradient(0, 0, 0, s); f.addColorStop(0, '#4a3f63'); f.addColorStop(0.5, '#1b1430'); f.addColorStop(1, '#0a0614'); g.fillStyle = f; g.fill();
  g.strokeStyle = '#b89cff'; g.lineWidth = s * 0.045; g.stroke();
  g.lineWidth = s * 0.06; g.strokeStyle = '#d9c8ff'; g.lineCap = 'round';
  g.beginPath(); g.moveTo(s * 0.33, s * 0.33); g.lineTo(s * 0.67, s * 0.67); g.moveTo(s * 0.67, s * 0.33); g.lineTo(s * 0.33, s * 0.67); g.stroke();
  if (cracked) { g.strokeStyle = '#ff5b6a'; g.lineWidth = s * 0.05; g.beginPath(); g.moveTo(s * 0.12, s * 0.42); g.lineTo(s * 0.4, s * 0.5); g.lineTo(s * 0.52, s * 0.3); g.lineTo(s * 0.88, s * 0.62); g.moveTo(s * 0.4, s * 0.5); g.lineTo(s * 0.46, s * 0.88); g.stroke(); }
}
function paintIcon(g: G, s: number, k: Kind) {
  const c = s / 2;
  const bg = g.createRadialGradient(c, c, 0, c, c, s * 0.34); bg.addColorStop(0, 'rgba(3,5,18,.92)'); bg.addColorStop(0.85, 'rgba(3,5,18,.8)'); bg.addColorStop(1, 'rgba(3,5,18,0)');
  g.fillStyle = bg; g.beginPath(); g.arc(c, c, s * 0.34, 0, 7); g.fill();
  g.lineCap = g.lineJoin = 'round';
  if (k === 'bomb') {
    g.fillStyle = '#ff9a3d'; g.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? s * 0.12 : s * 0.25, a = (i * Math.PI) / 8; g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r); } g.closePath(); g.fill();
    g.fillStyle = '#fff3d8'; g.beginPath(); g.arc(c, c, s * 0.075, 0, 7); g.fill();
  } else if (k === 'bolt') {
    poly(g, [[0.56, 0.22], [0.32, 0.54], [0.47, 0.54], [0.42, 0.79], [0.69, 0.44], [0.53, 0.44]].map(p => p.map(v => v * s))); g.fillStyle = '#ffe85a'; g.fill();
  } else if (k === 'ice') {
    g.strokeStyle = '#c8f5ff'; g.lineWidth = s * 0.05;
    for (let i = 0; i < 3; i++) { g.save(); g.translate(c, c); g.rotate((i * Math.PI) / 3); g.beginPath(); g.moveTo(0, -s * 0.25); g.lineTo(0, s * 0.25); for (const y of [-1, 1]) { g.moveTo(-s * 0.07, y * s * 0.22); g.lineTo(0, y * s * 0.14); g.lineTo(s * 0.07, y * s * 0.22); } g.stroke(); g.restore(); }
  } else if (k === 'rainbow') {
    ['#ff4d6d', '#ffb828', '#26f0aa', '#18d6ff', '#a66bff'].forEach((h, i) => { g.strokeStyle = h; g.lineWidth = s * 0.05; g.beginPath(); g.arc(c, c, s * (0.26 - i * 0.047), 0, 7); g.stroke(); });
  }
}

/** ブロック1個分の絵を、大きさ・色・スキンごとに1度だけ描いて使い回す */
export class Sprites {
  private m = new Map<string, HTMLCanvasElement>();
  constructor(private skin: string) {}
  get pop() { return POP_SKINS.has(this.skin); }
  get faces() { return FACED.has(this.skin); }
  col(c: number): RGB { return (this.pop ? POP : PALETTE)[c]; }
  set(skin: string) { if (skin !== this.skin) { this.skin = skin; this.m.clear(); } }
  private get(key: string, s: number, f: (g: G) => void) {
    let c = this.m.get(key);
    if (!c) { if (this.m.size > 260) this.m.clear(); c = canvas(s, s); f(c.getContext('2d')!); this.m.set(key, c); }
    return c;
  }
  block(px: number, c: number, k: Kind, hp?: number, mood: Mood = 0) {
    const s = Math.max(4, Math.round(px)), pop = this.pop; if (!this.faces) mood = 0;
    if (k === 'erode') return this.get(`e${s}`, s, g => (pop ? paintErodePop : paintErode)(g, s));
    if (k === 'curse') return this.get(`k${s}${hp}`, s, g => (pop ? paintCursePop : paintCurse)(g, s, hp === 1));
    return this.get(`${c}${k}${s}m${mood}`, s, g => { paintBlock(g, s, c, this.skin, mood); if (k !== 'n') paintIcon(g, s, k); });
  }
  glow(c: RGB) {
    const key = 'g' + c.join();
    return this.get(key, 64, g => { const f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, rgb(mix(c, W, 0.6), 1)); f.addColorStop(0.25, rgb(c, 0.55)); f.addColorStop(1, rgb(c, 0)); g.fillStyle = f; g.fillRect(0, 0, 64, 64); });
  }
}
