import type { RGB, Sprites } from './sprites';
import { rgb } from './sprites';

// 正二十面体
const P = (1 + Math.sqrt(5)) / 2, K = 1 / Math.hypot(1, P);
const V = [[-1, P, 0], [1, P, 0], [-1, -P, 0], [1, -P, 0], [0, -1, P], [0, 1, P], [0, -1, -P], [0, 1, -P], [P, 0, -1], [P, 0, 1], [-P, 0, -1], [-P, 0, 1]].map(v => v.map(n => n * K));
const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
/** 侵食された面 */
const BAD = new Set(F.flatMap((f, i) => { const m = [0, 1, 2].map(k => V[f[0]][k] + V[f[1]][k] + V[f[2]][k]); return m[0] * 1.1 - m[1] * 0.35 + m[2] * 0.25 > 1.5 ? [i] : []; }));

export function drawCore(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, t: number, spr: Sprites) {
  const beat = Math.pow(Math.max(0, Math.sin(t * 2.4)), 8), R = r * (0.72 + 0.02 * beat);
  g.save(); g.globalCompositeOperation = 'lighter';
  g.globalAlpha = 0.55 + 0.25 * beat; g.drawImage(spr.glow([50, 110, 255]), cx - r * 2, cy - r * 2, r * 4, r * 4);
  g.globalAlpha = 0.35 + 0.4 * beat; g.drawImage(spr.glow([255, 30, 60]), cx - r * 0.3, cy - r * 1.1, r * 2.3, r * 2.3); g.globalAlpha = 1;
  const ring = (k: number, tilt: number, sp: number, c: string, w: number, from: number, len: number) => { g.save(); g.translate(cx, cy); g.rotate(tilt); g.scale(1, 0.3); g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * k, t * sp + from, t * sp + from + len); g.stroke(); g.restore(); };
  ring(1.3, -0.35, 0.5, 'rgba(60,200,255,.75)', 3, 0, 4.2); ring(1.3, -0.35, 0.5, 'rgba(255,60,80,.9)', 5, 4.5, 0.9); ring(1.5, 0.5, -0.35, 'rgba(150,90,255,.6)', 2, 0, 5);
  g.globalCompositeOperation = 'source-over';
  const a = Math.sin(t * 0.33) * 0.55, b = 0.35 + Math.sin(t * 0.3) * 0.2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  const p = V.map(([x, y, z]) => { const X = x * ca + z * sa, Z = z * ca - x * sa; return [X, y * cb - Z * sb, y * sb + Z * cb]; });
  const faces = F.map((f, i) => { const m = [0, 1, 2].map(k => (p[f[0]][k] + p[f[1]][k] + p[f[2]][k]) / 3); return { f, i, m }; }).sort((u, v) => u.m[2] - v.m[2]);
  for (const { f, i, m } of faces) {
    const back = m[2] < 0, bad = BAD.has(i), out = bad ? 1.1 + 0.05 * Math.sin(t * 2 + i) : 1, lit = Math.max(0, m[0] * -0.5 + m[1] * -0.65 + m[2] * 0.6);
    const q = f.map(k => [cx + (p[k][0] + m[0] * (out - 1) * 1.6) * R, cy + (p[k][1] + m[1] * (out - 1) * 1.6) * R]);
    g.beginPath(); q.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    const c: RGB = bad ? [40 + 150 * lit, 6 + 10 * lit, 16 + 22 * lit] : [20 + 130 * lit * lit, 50 + 170 * lit, 150 + 105 * lit];
    if (back) { g.fillStyle = rgb(c.map(n => n * 0.4) as RGB, 0.9); g.fill(); g.strokeStyle = 'rgba(90,120,255,.3)'; g.lineWidth = 1; g.stroke(); continue; }
    const h = g.createLinearGradient(q[0][0], q[0][1], (q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2);
    h.addColorStop(0, rgb(c.map(n => Math.min(255, n * 1.45 + 25)) as RGB, 0.95)); h.addColorStop(1, rgb(c, 0.8)); g.fillStyle = h; g.fill();
    g.strokeStyle = bad ? `rgba(255,70,80,${0.6 + 0.4 * beat})` : 'rgba(205,240,255,.8)'; g.lineWidth = bad ? 2 : 1.4; g.lineJoin = 'round'; g.stroke();
    if (bad) { const M = [(q[0][0] + q[1][0] + q[2][0]) / 3, (q[0][1] + q[1][1] + q[2][1]) / 3]; g.strokeStyle = `rgba(255,120,90,${0.5 + 0.5 * beat})`; g.lineWidth = 1.3; g.beginPath(); q.forEach(([x, y], k) => { g.moveTo(M[0], M[1]); g.lineTo(M[0] + (x - M[0]) * 0.5 + (k - 1) * r * 0.04, M[1] + (y - M[1]) * 0.4); g.lineTo(x, y); }); g.stroke(); }
  }
  // 剥がれて漂う破片
  for (let k = 0; k < 9; k++) { const u = (t * 0.12 + k / 9) % 1, an = -0.7 + Math.sin(k * 9.1) * 0.9, d = R * (0.95 + u * 1.1), x = cx + Math.cos(an) * d, y = cy + Math.sin(an) * d, s = r * 0.055 * (1 - u) + 1, ro = t * 1.5 + k; g.fillStyle = `rgba(255,${60 + k * 8},70,${(1 - u) * Math.min(1, u * 8)})`; g.beginPath(); for (let j = 0; j < 3; j++) g.lineTo(x + Math.cos(ro + j * 2.1) * s, y + Math.sin(ro + j * 2.1) * s); g.fill(); }
  g.restore();
}
