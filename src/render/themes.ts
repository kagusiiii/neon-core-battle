import { canvas } from './sprites';
import { heart, round, star } from './pop';
type G = CanvasRenderingContext2D;
interface T { top: string; bot: string; a: string; b: string }
const T_: Record<string, T> = {
  void: { top: '#060a1f', bot: '#02030b', a: '30,80,220', b: '110,50,220' },
  nebula: { top: '#120a2e', bot: '#04030f', a: '190,50,200', b: '50,90,255' },
  reactor: { top: '#1c0911', bot: '#050206', a: '255,70,50', b: '255,170,50' },
  abyss: { top: '#02161f', bot: '#010509', a: '20,190,200', b: '20,90,190' },
  solar: { top: '#1a1206', bot: '#060308', a: '255,180,50', b: '230,70,110' },
  sweets: { top: '#ffd9ec', bot: '#d9f3ff', a: '255,130,190', b: '120,200,255' },
  sora: { top: '#8fd6ff', bot: '#e9fbff', a: '255,255,255', b: '255,214,90' },
  party: { top: '#ffe89a', bot: '#ffb3d6', a: '255,110,170', b: '90,190,255' },
  singularity: { top: '#07060c', bot: '#000000', a: '200,200,255', b: '130,60,255' },
};
/** 明るい背景。文字やボタンの配色もこれで切り替わる */
export const POP_THEMES = new Set(['sweets', 'sora', 'party']);
const CONF = ['#ff7ab5', '#ffc93c', '#5ad1e8', '#b58cff', '#84d96a'];
const rnd = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

function cloud(g: G, x: number, y: number, s: number, col: string) { g.fillStyle = col; g.beginPath(); for (const [a, b, q] of [[-1, 0, 0.55], [-0.35, -0.4, 0.7], [0.45, -0.25, 0.62], [1.05, 0.05, 0.48]]) { g.moveTo(x + a * s + q * s, y + b * s); g.arc(x + a * s, y + b * s, q * s, 0, 7); } g.fill(); round(g, x - s * 1.5, y, s * 3, s * 0.55, s * 0.27); g.fill(); }
function popBack(g: G, id: string, W: number, H: number, r: () => number) {
  const M = Math.max(W, H);
  if (id === 'sweets') {
    g.fillStyle = 'rgba(255,255,255,.38)'; for (let y = 0, j = 0; y < H + 30; y += 34, j++) for (let x = (j % 2) * 22; x < W + 30; x += 44) { g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill(); }
    cloud(g, W * 0.1, H * 0.985, M * 0.085, '#fff'); cloud(g, W * 0.52, H * 1.0, M * 0.1, '#fff'); cloud(g, W * 0.95, H * 0.98, M * 0.08, '#fff');
  } else if (id === 'sora') {
    ['#ff9fbf', '#ffd27a', '#fff3a0', '#b5ecab', '#a5dcff', '#cdb8ff'].forEach((c, i) => { g.strokeStyle = c; g.globalAlpha = 0.75; g.lineWidth = M * 0.022; g.beginPath(); g.arc(W * 0.5, H * 0.62, M * (0.5 - i * 0.022), Math.PI, 0); g.stroke(); }); g.globalAlpha = 1;
    for (let i = 0; i < 6; i++) cloud(g, r() * W, H * (0.06 + i * 0.16), 16 + r() * 26, 'rgba(255,255,255,.85)'); cloud(g, W * 0.2, H * 0.99, M * 0.1, '#fff'); cloud(g, W * 0.8, H * 1.0, M * 0.11, '#fff');
  } else {
    g.fillStyle = 'rgba(255,255,255,.3)'; for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8; g.beginPath(); g.moveTo(W / 2, H * 0.36); g.arc(W / 2, H * 0.36, M * 1.2, a, a + Math.PI / 16); g.fill(); }
    for (let i = 0; i < 46; i++) { const x = r() * W, y = r() * H, s = 4 + r() * 6; g.fillStyle = CONF[i % 5]; g.globalAlpha = 0.6; if (i % 3 === 0) star(g, x, y, s, r() * 6); else if (i % 3 === 1) { g.save(); g.translate(x, y); g.rotate(r() * 6); g.fillRect(-s, -s * 0.35, s * 2, s * 0.7); g.restore(); } else { g.beginPath(); g.arc(x, y, s * 0.6, 0, 7); g.fill(); } } g.globalAlpha = 1;
  }
}
/** 動かない部分は1枚に焼いておく */
export function makeBackdrop(id: string, W: number, H: number, k: number) {
  const c = canvas(W * k, H * k), g = c.getContext('2d')!, t = T_[id] ?? T_.void, r = rnd(id.length * 991 + 7); g.scale(k, k);
  const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, t.top); f.addColorStop(1, t.bot); g.fillStyle = f; g.fillRect(0, 0, W, H);
  if (POP_THEMES.has(id)) { popBack(g, id, W, H, r); return c; }
  const blob = (x: number, y: number, R: number, col: string, a: number) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(0, 0, W, H); };
  const M = Math.max(W, H);
  blob(W * 0.15, H * 0.12, M * 0.5, t.a, 0.24); blob(W * 0.95, H * 0.7, M * 0.55, t.b, 0.2);
  for (let i = 0; i < 110; i++) { g.fillStyle = `rgba(210,225,255,${0.1 + r() * 0.5})`; const s = r() < 0.9 ? 1 : 1.8; g.fillRect(r() * W, r() * H, s, s); }
  g.lineWidth = 1;
  if (id === 'nebula') for (let i = 0; i < 16; i++) blob(r() * W, r() * H, M * (0.08 + r() * 0.2), r() < 0.5 ? t.a : t.b, 0.09);
  else if (id === 'reactor') { const s = 30; g.strokeStyle = `rgba(${t.a},.1)`; for (let y = 0, j = 0; y < H + s; y += s * 1.5, j++) for (let x = (j % 2) * s * 0.866; x < W + s; x += s * 1.732) { g.beginPath(); for (let a = 0; a < 6; a++) g.lineTo(x + Math.sin((a * Math.PI) / 3) * s, y + Math.cos((a * Math.PI) / 3) * s); g.closePath(); g.stroke(); if (r() < 0.07) { g.fillStyle = `rgba(${t.b},.07)`; g.fill(); } } }
  else if (id === 'abyss') { g.strokeStyle = `rgba(${t.a},.1)`; for (let j = 0; j < 22; j++) { g.beginPath(); for (let x = 0; x <= W; x += 8) g.lineTo(x, (j / 21) * H + Math.sin(x * 0.012 + j * 0.5) * 18 + Math.sin(x * 0.031 + j) * 6); g.stroke(); } }
  else if (id === 'solar') { g.strokeStyle = `rgba(${t.a},.09)`; for (let a = 0; a < 48; a++) { g.beginPath(); g.moveTo(W / 2, -20); g.lineTo(W / 2 + Math.cos((a / 48) * Math.PI) * M * 1.5, Math.sin((a / 48) * Math.PI) * M * 1.5); g.stroke(); } blob(W / 2, -30, M * 0.35, t.a, 0.4); }
  else if (id === 'singularity') for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${i % 3 ? t.b : t.a},${0.03 + r() * 0.09})`; g.beginPath(); g.ellipse(W / 2, H * 0.42, 60 + i * i * 0.9 + i * 8, (60 + i * i * 0.9 + i * 8) * 0.42, -0.4, r() * 6, r() * 6 + 3.5); g.stroke(); }
  else { const h = H * 0.7; g.strokeStyle = `rgba(${t.a},.17)`; for (let i = -14; i <= 14; i++) { g.beginPath(); g.moveTo(W / 2 + i * 14, h); g.lineTo(W / 2 + i * 130, H); g.stroke(); } }
  return c;
}
/** 軽い動きだけを毎フレーム足す */
export function drawTheme(g: G, id: string, W: number, H: number, t: number, boost: number) {
  if (POP_THEMES.has(id)) {
    for (let i = 0; i < 14; i++) { const s = 12 + (i % 5) * 6, x = (((Math.sin(i * 127.1) * 43758.5) % 1) + 1) % 1 * W + Math.sin(t * 0.8 + i) * 12, L = H + 60, y = H + 30 - ((i * 97.3 + t * s * (1 + boost * 5)) % L), q = 4 + (i % 4) * 2; g.fillStyle = CONF[i % 5]; g.globalAlpha = 0.55 + boost * 0.4; if (i % 3 === 0) heart(g, x, y, q); else if (i % 3 === 1) star(g, x, y, q * 1.2, t + i); else { g.beginPath(); g.arc(x, y, q * 0.7, 0, 7); g.fill(); } }
    g.globalAlpha = 1; return;
  }
  const c = T_[id] ?? T_.void; g.save(); g.globalCompositeOperation = 'lighter';
  if (id === 'void' || !T_[id]) { const h = H * 0.7; for (let i = 0; i < 9; i++) { const u = ((i + t * (0.25 + boost)) % 9) / 9, y = h + (H - h) * u * u; g.fillStyle = `rgba(${c.a},${0.28 * u})`; g.fillRect(0, y, W, 1); } }
  const n = 18, up = id === 'reactor' || id === 'solar' ? -1 : 1;
  for (let i = 0; i < n; i++) {
    const s = 14 + (i % 5) * 9, x = ((Math.sin(i * 127.1) * 43758.5) % 1 + 1) % 1 * W, L = H + 80; let y = (i * 97.3 + t * s * (1 + boost * 5)) % L - 40; if (up < 0) y = H - y;
    g.fillStyle = `rgba(${i % 2 ? c.a : c.b},${0.3 + boost * 0.3})`; g.fillRect(x, y, 1.5, 7 + (i % 4) * 5 + boost * 40);
  }
  g.restore();
}
