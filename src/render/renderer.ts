import type { Engine } from '../game/engine';
import { N, WARN_TIME } from '../game/engine';
import { size, type Cells } from '../game/shapes';
import type { Cell, GameEvent, Piece } from '../game/types';
import { drawTheme, makeBackdrop, POP_THEMES } from './themes';
import { drawMascot, heart, round, star, type Mood } from './pop';
import type { Snap } from '../net/types';
import { jamArea } from '../game/vs';
import { computeLayout, type Layout, type Rect } from './layout';
import { canvas, rgb, type RGB, Sprites } from './sprites';
import { drawCore } from './core3d';

interface Particle { on: boolean; x: number; y: number; vx: number; vy: number; g: number; life: number; max: number; r: number; a: number; va: number; c: RGB; shard: boolean }
interface Ring { x: number; y: number; r: number; life: number; max: number; c: RGB; w: number }
interface Bolt { p: number[][]; life: number; max: number; c: RGB }
interface Beam { row: boolean; k: number; life: number; c: RGB }
interface Pop { cell: Cell; i: number; t: number; dur: number; burst: boolean }
interface Text { s: string; x: number; y: number; life: number; max: number; size: number; c: string; rainbow: boolean; praise: number }
/** 壊したブロックからゲージへ飛ぶ光 */
interface Orb { x: number; y: number; mx: number; my: number; tx: number; ty: number; t: number; c: RGB; hit?: 'foe' | 'me' }
export interface Drag { slot: number; piece: Piece; x: number; y: number; lift: number; cell: { x: number; y: number } | null; grow: number }
interface Fly { slot: number; piece: Piece; x: number; y: number; t: number }

const RED: RGB = [255, 40, 62], WHITE: RGB = [255, 255, 255], ICE: RGB = [120, 225, 255], GOLD: RGB = [255, 200, 80];
const FONT = 'Oxanium, "Hiragino Sans", "Noto Sans JP", sans-serif', POPFONT = 'MochiyPop, "Hiragino Maru Gothic ProN", "Noto Sans JP", sans-serif';
const PRAISE = { neon: ['NICE', 'GREAT', 'AMAZING', 'INSANE', 'GODLIKE'], pop: ['いいね！', 'すごい！', 'さいこう！', 'てんさい！', '神ってる！！'] };
const PRAISE_C = [['#c9f4ff', '#39c8ff'], ['#d4ffb0', '#2fe08a'], ['#fff3a8', '#ffab1f'], ['#ffd0ea', '#ff4fa3'], ['#ffffff', '#b45cff']];
const hsl = (h: number, a = 1, l = 60) => `hsla(${h % 360},100%,${l}%,${a})`;
const HUES: RGB[] = [[255, 70, 90], [255, 184, 40], [160, 255, 80], [38, 240, 170], [24, 214, 255], [110, 110, 255], [255, 62, 205]];

export class Renderer {
  g: CanvasRenderingContext2D;
  L!: Layout; W = 0; H = 0; ox = 0; oy = 0; dpr = 1; private q = 1; private slowFrames = 0;
  spr: Sprites; theme = 'void'; calm = false;
  t = 0; shake = 0; private flash = 0; private flashC: RGB = WHITE;
  private parts: Particle[] = Array.from({ length: 760 }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, g: 0, life: 0, max: 1, r: 1, a: 0, va: 0, c: WHITE, shard: false }));
  private pi = 0; private rings: Ring[] = []; private bolts: Bolt[] = []; private beams: Beam[] = []; private pops: Pop[] = []; private texts: Text[] = [];
  private land = new Map<number, number>(); private spawn = new Map<number, number>();
  private orbs: Orb[] = []; private punch = 0; private heat = 0; private hotNow = 0; onOrb: ((n: number) => void) | null = null; private orbN = 0;
  drag: Drag | null = null; private flies: Fly[] = []; private rot = [0, 0, 0]; private trayIn = 0;
  /** 相手の最新の盤面 */
  rival: Snap | null = null; jamming = false; private rivalShake = 0; private rivalPrev: (Cell | null)[] = [];
  aim: number | null = null; aiming = false; heartPulse = 0; private vig!: HTMLCanvasElement; private back!: HTMLCanvasElement; private boardBg!: HTMLCanvasElement; private dead = 0;

  constructor(private cv: HTMLCanvasElement, skin: string) { this.g = cv.getContext('2d', { alpha: false })!; this.spr = new Sprites(skin); }

  resize(W: number, H: number, inner: Rect) {
    this.W = W; this.H = H; this.ox = inner.x; this.oy = inner.y;
    this.L = computeLayout(inner.w, inner.h);
    for (const r of [this.L.hud, this.L.bar, this.L.board, this.L.skills, this.L.tray, this.L.rival]) { r.x += inner.x; r.y += inner.y; }
    this.dpr = Math.min(window.devicePixelRatio || 1, 2) * this.q;
    this.cv.width = Math.round(W * this.dpr); this.cv.height = Math.round(H * this.dpr);
    this.prebuild();
  }
  /** 明るい背景のときは、加算ではなく塗りで描く */
  get light() { return POP_THEMES.has(this.theme); }
  private get font() { return this.light || this.spr.pop ? POPFONT : FONT; }
  setTheme(t: string) { this.theme = t; if (this.W) this.prebuild(); }

  private prebuild() {
    const { W, H, L } = this;
    this.back = makeBackdrop(this.theme, W, H, Math.min(this.dpr, 1.5));
    const v = (this.vig = canvas(W / 4, H / 4)), vg = v.getContext('2d')!;
    const e = Math.min(v.width, v.height) * 0.3;
    for (const [x0, y0, x1, y1] of [[0, 0, e, 0], [v.width, 0, v.width - e, 0], [0, 0, 0, e], [0, v.height, 0, v.height - e]]) {
      const f = vg.createLinearGradient(x0, y0, x1, y1); f.addColorStop(0, 'rgba(255,16,44,.85)'); f.addColorStop(0.35, 'rgba(255,16,44,.3)'); f.addColorStop(1, 'rgba(255,16,44,0)'); vg.fillStyle = f; vg.fillRect(0, 0, v.width, v.height);
    }
    const b = (this.boardBg = canvas(L.board.w * this.dpr, L.board.h * this.dpr)), g = b.getContext('2d')!;
    g.scale(this.dpr, this.dpr); const pop = this.light;
    if (pop) { round(g, 0, 0, L.board.w, L.board.h, 10); g.fillStyle = '#6a4bb0'; } else { g.beginPath(); g.rect(0, 0, L.board.w, L.board.h); g.fillStyle = 'rgba(3,6,20,.82)'; } g.fill();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const m = L.cs * 0.035, X = x * L.cs + m, Y = y * L.cs + m, s = L.cs - 2 * m, f = g.createLinearGradient(X, Y, X, Y + s);
      if (pop) { round(g, X, Y, s, s, s * 0.24); g.fillStyle = (x + y) % 2 ? '#513691' : '#573b9b'; g.fill(); continue; }
      f.addColorStop(0, 'rgba(8,14,38,.95)'); f.addColorStop(1, 'rgba(24,38,82,.8)'); g.fillStyle = f; g.fillRect(X, Y, s, s);
      g.strokeStyle = 'rgba(92,130,230,.17)'; g.lineWidth = 1; g.strokeRect(X + 0.5, Y + 0.5, s - 1, s - 1);
    }
  }
  /** 重い端末では解像度を段階的に落として 60fps を守る */
  watch(dt: number) {
    if (dt > 0.024) this.slowFrames++; else this.slowFrames = Math.max(0, this.slowFrames - 0.5);
    if (this.slowFrames > 50 && this.q > 0.5) { this.q = this.q > 0.75 ? 0.75 : 0.5; this.slowFrames = 0; this.resize(this.W, this.H, this.inner()); }
  }
  private inner(): Rect { return { x: this.ox, y: this.oy, w: this.iw, h: this.ih }; }
  iw = 0; ih = 0;

  // ---------- 座標 ----------
  center(i: number) { const { board: b, cs } = this.L; return { x: b.x + ((i % N) + 0.5) * cs, y: b.y + (Math.floor(i / N) + 0.5) * cs }; }
  slotRect(i: number): Rect { const { tray, slot } = this.L; return { x: tray.x + i * slot, y: tray.y, w: slot, h: tray.h }; }
  slotScale(p: Piece) { const { tray, slot, cs } = this.L, z = size(p.cells), m = Math.max(z.w, z.h); return Math.min((slot - 14) / m, (tray.h - 12) / m, cs * 0.74); }
  /** ドラッグ中のピースの左上座標 */
  dragOrigin(d: Drag) { const z = size(d.piece.cells), { cs } = this.L; return { x: d.x - (z.w * cs) / 2, y: d.y - d.lift - (z.h * cs) / 2 }; }

  // ---------- エフェクト ----------
  private emit(x: number, y: number, c: RGB, n: number, sp: number, o: { shard?: boolean; g?: number; life?: number; r?: number } = {}) {
    if (this.calm) n = Math.ceil(n * 0.4); if (this.q < 1) n = Math.ceil(n * 0.6);
    for (let k = 0; k < n; k++) {
      const p = this.parts[this.pi]; this.pi = (this.pi + 1) % this.parts.length;
      const a = Math.random() * 6.283, v = sp * (0.25 + Math.random() * 0.9);
      Object.assign(p, { on: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.2, g: o.g ?? 520, max: (o.life ?? 0.75) * (0.6 + Math.random() * 0.7), r: (o.r ?? 4) * (0.6 + Math.random() * 0.8), a, va: (Math.random() - 0.5) * 16, c, shard: !!o.shard });
      p.life = p.max;
    }
  }
  private ring(x: number, y: number, r: number, c: RGB, max = 0.5, w = 5) { this.rings.push({ x, y, r, c, life: max, max, w }); }
  bump(n: number) { this.shake = Math.max(this.shake, this.calm ? n * 0.15 : n); }
  private flashIt(a: number, c: RGB) { this.flash = Math.max(this.flash, this.calm ? a * 0.25 : a); this.flashC = c; }
  text(s: string, x: number, y: number, size_: number, c = '#fff', rainbow = false, max = 0.95) { this.texts.push({ s, x, y, size: size_, c, rainbow, life: max, max, praise: -1 }); }
  private praise(k: number, y: number) { const { board: b, cs } = this.L; this.texts = this.texts.filter(t => t.praise < 0); this.texts.push({ s: PRAISE[this.light || this.spr.pop ? 'pop' : 'neon'][k], x: b.x + b.w / 2, y: Math.max(b.y + cs * 1.2, Math.min(b.y + b.h - cs * 1.1, y)), size: Math.min(b.w * 0.2, cs * (1.05 + k * 0.17)), c: '#fff', rainbow: k >= 3, life: 1.15 + k * 0.1, max: 1.15 + k * 0.1, praise: k }); }
  /** 揃う位置に来た瞬間の手応え */
  setHot(n: number) { this.hotNow = n; if (n) this.punch = Math.max(this.punch, 0.012); }
  private zig(x0: number, y0: number, x1: number, y1: number, c: RGB, max = 0.35) {
    const p = [[x0, y0]], n = 9, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
    for (let i = 1; i < n; i++) { const o = (Math.random() - 0.5) * this.L.cs * 0.8; p.push([x0 + (dx * i) / n - (dy / l) * o, y0 + (dy * i) / n + (dx / l) * o]); }
    p.push([x1, y1]); this.bolts.push({ p, life: max, max, c });
  }
  /** 攻撃の光を、撃った側から受ける側へ飛ばす */
  private volley(x: number, y: number, tx: number, ty: number, sp: number, n: number, hit: 'foe' | 'me') {
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.28; this.orbs.push({ x, y, mx: (x + tx) / 2 + (Math.random() - 0.5) * 220, my: Math.min(y, ty) - 20 - Math.random() * 90, tx: tx + Math.cos(a) * sp * Math.random(), ty: ty + Math.sin(a) * (hit === 'foe' ? sp : 6) * Math.random(), t: -0.1 - k * 0.03, c: hit === 'foe' ? HUES[k % 7] : RED, hit }); }
  }
  celebrate() { const { board: b } = this.L; for (let k = 0; k < 9; k++) { const x = b.x + Math.random() * b.w, y = b.y + Math.random() * b.h * 0.8, c = HUES[k % 7]; this.emit(x, y, c, 26, 300, { g: 240, life: 1.4 }); this.ring(x, y, 90, c, 0.8); } this.flashIt(0.35, GOLD); }
  spinTray(i: number) { this.rot[i] = 1; }
  flyBack(d: Drag) { const o = this.dragOrigin(d); this.flies.push({ slot: d.slot, piece: d.piece, x: o.x, y: o.y, t: 0 }); }
  reset() { this.pops = []; this.texts = []; this.orbs = []; this.punch = 0; this.heat = 0; this.hotNow = 0; this.rings = []; this.bolts = []; this.beams = []; this.flies = []; this.land.clear(); this.spawn.clear(); this.dead = 0; this.drag = null; this.aiming = false; this.jamming = false; this.rivalPrev = []; this.rivalShake = 0; this.shake = 0; this.flash = 0; this.parts.forEach(p => (p.on = false)); }

  handle(ev: GameEvent, e: Engine) {
    const { cs, board: b } = this.L, awake = e.s.awakenT > 0, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    switch (ev.t) {
      case 'place': ev.cells.forEach(i => { this.land.set(i, 0); const p = this.center(i); this.emit(p.x, p.y + cs * 0.3, this.spr.col(ev.c), 5, 120, { r: 3.4, life: 0.45 }); }); for (const i of ev.cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = (i % N) + dx, y = ((i / N) | 0) + dy, j = y * N + x; if (x >= 0 && y >= 0 && x < N && y < N && !this.land.has(j) && e.s.board[j]) this.land.set(j, 0.42); } this.bump(2); this.punch = Math.max(this.punch, 0.008); break;
      case 'clear': {
        const rainbow = awake || ev.combo >= 5;
        ev.gone.forEach((q, k) => {
          this.pops.push({ cell: q.cell, i: q.i, t: -q.delay, dur: 0.26, burst: false });
          this.land.delete(q.i); this.spawn.delete(q.i);
          if (k < 40 && awake) { const p = this.center(q.i); if (k % 3 === 0) this.ring(p.x, p.y, cs * 1.3, HUES[k % 7], 0.45, 3); }
        });
        ev.rows.forEach((k, j) => this.beams.push({ row: true, k, life: 0.45, c: rainbow ? HUES[(j * 2) % 7] : [150, 220, 255] }));
        ev.cols.forEach((k, j) => this.beams.push({ row: false, k, life: 0.45, c: rainbow ? HUES[(j * 2 + 3) % 7] : [150, 220, 255] }));
        const m = ev.gone.reduce((a, q) => { const p = this.center(q.i); return { x: a.x + p.x, y: a.y + p.y }; }, { x: 0, y: 0 }), n = Math.max(1, ev.gone.length);
        const x = ev.gone.length ? m.x / n : cx, y = ev.gone.length ? m.y / n : cy;
        this.bump(ev.cause === 'line' ? 3 + ev.n * 3.5 : ev.cause === 'auto' ? 4 : 15);
        if (ev.n >= 2 || ev.cause !== 'line') { this.ring(x, y, cs * (2.5 + ev.n), rainbow ? HUES[ev.combo % 7] : WHITE, 0.55, 8); }
        this.punch = Math.max(this.punch, Math.min(0.1, 0.02 + ev.n * 0.016 + Math.min(ev.combo, 10) * 0.003));
        if (ev.n >= 3) this.flashIt(0.35, WHITE);
        // 連鎖が伸びるほど花火が増える
        if (ev.cause === 'line' && ev.combo >= 3) { const f = Math.min(6, Math.floor(ev.combo / 3) + ev.n - 1); for (let k = 0; k < f; k++) { const c = HUES[(ev.combo + k * 2) % 7], fx = b.x + (0.1 + 0.8 * Math.random()) * b.w, fy = b.y + (0.05 + 0.6 * Math.random()) * b.h; this.emit(fx, fy, c, 14, 330, { g: 260, life: 1.1, r: 5, shard: true }); this.ring(fx, fy, cs * 1.6, c, 0.55, 4); } }
        { const to = e.s.energy >= 100 ? { x: this.L.hud.x + this.L.hud.w / 2, y: this.L.hud.y + this.L.hud.h * 0.4 } : null, sk = this.L.skills, step = Math.max(1, Math.ceil(ev.gone.length / (this.calm ? 6 : 20)));
          if (!this.orbs.length) this.orbN = 0;
          ev.gone.forEach((q, k) => { if (k % step) return; const p = this.center(q.i); this.orbs.push({ x: p.x, y: p.y, mx: p.x + (Math.random() - 0.5) * cs * 7, my: p.y - cs * (0.5 + Math.random() * 2.5), tx: to ? to.x + (Math.random() - 0.5) * 60 : sk.x + sk.w * (0.1 + 0.8 * Math.random()), ty: to ? to.y : sk.y + 8, t: -q.delay - 0.18 - (k / step) * 0.022, c: ev.combo >= 5 || awake ? HUES[k % 7] : q.cell.k === 'erode' ? RED : this.spr.col(q.cell.c) }); }); }
        if (ev.cause === 'skill' && ev.at !== undefined) { const p = this.center(ev.at); this.flashIt(0.5, [120, 180, 255]); for (let k = 0; k < 7; k++) { const a = Math.random() * 6.28; this.zig(p.x, p.y, p.x + Math.cos(a) * cs * 3.5, p.y + Math.sin(a) * cs * 3.5, [130, 190, 255], 0.5); } this.ring(p.x, p.y, cs * 5, [90, 170, 255], 0.7, 12); }
        if (ev.cause === 'rescue') { this.flashIt(0.8, WHITE); this.ring(cx, cy, b.w, GOLD, 1, 14); }
        if (ev.score > 0) {
          const tx = Math.max(b.x + 60, Math.min(b.x + b.w - 60, x));
          const pw = ev.cause === 'line' ? ev.n + Math.floor(ev.combo / 3) + (ev.gone.length >= 22 ? 1 : 0) : 0;
          if (pw >= 2 && !(ev.combo % 6 === 0 && ev.combo)) this.praise(Math.min(4, pw - 2), y + cs * 1.55);
          if (e.s.mode !== 'vs') this.text('+' + ev.score.toLocaleString(), tx, y, Math.min(46, 22 + ev.n * 5), '#fff', rainbow);
          if (ev.combo >= 2) this.text(ev.combo + ' COMBO', cx, Math.max(b.y + 24, y - cs * 1.15), Math.min(44, 20 + ev.combo * 2), '#ffd76a', ev.combo >= 5, 1.1);
        }
        break;
      }
      case 'attack': {
        const p = this.center(ev.at), r = this.L.rival;
        if (ev.sent) { this.text('おじゃま +' + ev.sent, cx, p.y + cs * 0.2, Math.min(42, 21 + ev.sent * 1.6), '#ffe14d', ev.sent >= 8, 1.1); this.volley(p.x, p.y, r.x + r.w / 2, r.y + r.h / 2, r.w * 0.35, Math.min(18, 3 + ev.sent), 'foe'); }
        if (ev.cancel) { this.text('相殺 ' + ev.cancel, cx, p.y + cs * 1.1, 24, '#8feaff', false, 1); this.ring(cx, cy, b.w * 0.6, ICE, 0.5, 7); }
        break;
      }
      case 'incoming': { const r = this.L.rival; this.volley(r.x + r.w / 2, r.y + r.h / 2, cx, b.y + 4, b.w * 0.4, Math.min(16, 3 + ev.n), 'me'); break; }
      case 'jamWarn': this.text('JAM!', cx, b.y + cs * 0.9, 34, '#e3b8ff', false, 1.2); this.bump(5); break;
      case 'jam': ev.cells.forEach(i => { this.spawn.set(i, 0); const p = this.center(i); this.ring(p.x, p.y, cs * 1.5, [190, 110, 255], 0.45, 6); this.emit(p.x, p.y, [190, 110, 255], 12, 200, { shard: true }); }); this.bump(9); break;
      case 'crack': { const p = this.center(ev.i); this.emit(p.x, p.y, [190, 160, 255], 12, 170, { shard: true }); this.ring(p.x, p.y, cs, [190, 160, 255], 0.35); break; }
      case 'special': {
        const p = this.center(ev.i);
        if (ev.k === 'bomb') { this.ring(p.x, p.y, cs * 2.6, [255, 150, 60], 0.5, 12); this.emit(p.x, p.y, [255, 140, 50], 34, 380, { life: 0.8, r: 6 }); this.bump(9); this.flashIt(0.2, [255, 150, 60]); }
        if (ev.k === 'bolt') { this.zig(b.x, p.y, b.x + b.w, p.y, [255, 232, 90], 0.5); this.zig(b.x, p.y, b.x + b.w, p.y, WHITE, 0.3); this.zig(p.x, b.y, p.x, b.y + b.h, [255, 232, 90], 0.5); this.zig(p.x, b.y, p.x, b.y + b.h, WHITE, 0.3); this.bump(8); this.flashIt(0.25, [255, 240, 150]); }
        if (ev.k === 'ice') { this.ring(cx, cy, b.w * 0.8, ICE, 0.8, 10); this.emit(p.x, p.y, ICE, 30, 260, { g: 60, life: 1.2 }); }
        if (ev.k === 'rainbow') { HUES.forEach((c, k) => this.ring(p.x, p.y, cs * (1.5 + k * 0.5), c, 0.5 + k * 0.05, 4)); HUES.forEach(c => this.emit(p.x, p.y, c, 6, 300, { g: 0, life: 1 })); }
        break;
      }
      case 'erode': ev.cells.forEach(i => { this.spawn.set(i, 0); const p = this.center(i); this.emit(p.x, p.y, RED, 12, 150, { g: -60, life: 0.8 }); this.ring(p.x, p.y, cs * 1.4, RED, 0.4, 5); }); this.bump(3); break;
      case 'blocked': { const p = this.center(ev.i); this.ring(p.x, p.y, cs * 1.8, ICE, 0.5, 6); this.text('BLOCK', p.x, p.y, 20, '#8feaff'); break; }
      case 'skill': if (ev.k === 'freeze') { this.ring(cx, cy, b.w, ICE, 0.9, 16); this.flashIt(0.4, ICE); } if (ev.k === 'over') { this.ring(cx, cy, b.w, GOLD, 0.9, 16); this.flashIt(0.4, GOLD); this.emit(cx, cy, GOLD, 50, 420, { g: 0, life: 1 }); } if (ev.k === 'reverse') this.flashIt(0.2, [150, 90, 255]); break;
      case 'awaken': this.flashIt(0.9, WHITE); this.bump(16); HUES.forEach((c, k) => this.ring(cx, cy, b.w * (0.5 + k * 0.12), c, 0.8 + k * 0.08, 8)); break;
      case 'limitBreak': this.flashIt(0.6, ICE); this.bump(12); this.ring(cx, cy, b.w, WHITE, 0.8, 14); HUES.forEach(c => this.emit(cx, cy, c, 10, 480, { g: 0, life: 1 })); break;
      case 'energyFull': { const k = this.L.skills; this.ring(k.x + k.w / 2, k.y + k.h / 2, k.w * 0.6, GOLD, 0.6, 8); for (let i = 0; i < 4; i++) this.emit(k.x + k.w * (i + 0.5) / 4, k.y + 6, HUES[i * 2 % 7], 12, 260, { g: 420, life: 0.8, shard: true }); break; }
      case 'lastChance': this.flashIt(1, WHITE); this.bump(20); break;
      case 'allClear': this.celebrate(); break;
      case 'chaos': ev.cells.forEach(i => { const p = this.center(i); if (ev.k === 'gift') { this.ring(p.x, p.y, cs * 1.3, GOLD, 0.5); this.emit(p.x, p.y, GOLD, 10, 150); } else { if (ev.k === 'curse' || ev.k === 'surge') this.spawn.set(i, 0); else this.land.set(i, 0); } }); this.bump(ev.k === 'quake' ? 14 : 6); break;
      case 'refill': this.trayIn = 0; break;
      case 'over': this.dead = ev.reason === 'win' || ev.reason === 'time' ? 0 : 0.0001; if (ev.reason === 'win') this.celebrate(); else this.bump(14); break;
    }
  }

  // ---------- 描画 ----------
  private begin(dt: number) {
    const g = this.g; this.t += dt;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.drawImage(this.back, 0, 0, this.W, this.H);
  }
  menu(dt: number, core: { x: number; y: number; r: number } | null, dim: boolean) {
    this.begin(dt); drawTheme(this.g, this.theme, this.W, this.H, this.t, 0);
    if (core && !dim) { if (this.light) drawMascot(this.g, core.x, core.y, core.r, this.t); else drawCore(this.g, core.x, core.y, core.r, this.t, this.spr); }
  }

  game(dt: number, real: number, e: Engine, danger: number) {
    this.begin(dt);
    const g = this.g, s = e.s, { board: b, cs, bar } = this.L, awake = s.awakenT > 0, rb = awake || s.combo >= 5;
    drawTheme(g, this.theme, this.W, this.H, this.t, awake ? 1 : 0);
    if (this.shake > 0.2) { g.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake); this.shake *= Math.pow(0.002, dt); } else this.shake = 0;
    // 消した瞬間だけ盤面へぐっと寄る
    if (this.punch > 0.001) { const z = 1 + (this.calm ? this.punch * 0.3 : this.punch), X = b.x + b.w / 2, Y = b.y + b.h / 2; g.translate(X, Y); g.scale(z, z); g.translate(-X, -Y); this.punch *= Math.pow(0.0012, real); } else this.punch = 0;
    // コンボが続くほど、盤面の裏から光が強く広がる
    this.heat += ((s.over ? 0 : awake ? 1 : Math.min(0.85, Math.max(0, s.combo - 1) * 0.13)) - this.heat) * Math.min(1, dt * 5);
    if (this.heat > 0.02) {
      const X = b.x + b.w / 2, Y = b.y + b.h / 2, R = Math.hypot(this.W, this.H); if (!this.light) g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 12; k++) { const a = this.t * (0.15 + this.heat * 0.5) + (k * Math.PI) / 6; g.fillStyle = this.light ? (k % 2 ? `rgba(255,255,255,${this.heat * 0.6})` : hsl(this.t * 60 + k * 30, this.heat * 0.4, 72)) : hsl((rb ? this.t * 90 : 200) + k * (rb ? 30 : 6), this.heat * 0.2, 55); g.beginPath(); g.moveTo(X, Y); g.arc(X, Y, R, a, a + 0.26); g.fill(); }
      g.globalCompositeOperation = 'source-over';
      if (awake && !this.calm && Math.random() < dt * 34) this.emit(Math.random() * this.W, -8, HUES[(Math.random() * 7) | 0], 1, 60, { g: 190, life: 2.6, r: 7, shard: true });
    }
    this.drawBar(e, bar, danger);

    // 盤面
    g.drawImage(this.boardBg, b.x, b.y, b.w, b.h);
    if (rb && !this.dead) {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 64; i++) { const x = i % N, y = (i / N) | 0; g.fillStyle = hsl(this.t * 90 + (x + y) * 24, (awake ? 0.24 : 0.1) * (0.75 + 0.25 * Math.sin(this.t * 4 + x - y))); g.fillRect(b.x + x * cs + 1, b.y + y * cs + 1, cs - 2, cs - 2); }
      g.globalCompositeOperation = 'source-over';
    }
    this.frame(b, rb, s.freezeT > 0, danger);

    // 侵食の予告
    const wt = s.mode === 'daily' ? 0.55 : Math.max(0, 1 - s.erodeT / WARN_TIME);
    for (const i of s.targets) {
      if (s.board[i]) continue;
      const p = this.center(i), pu = 0.5 + 0.5 * Math.sin(this.t * (7 + wt * 14));
      g.fillStyle = rgb(RED, 0.12 + 0.28 * wt * pu); g.fillRect(p.x - cs / 2 + 2, p.y - cs / 2 + 2, cs - 4, cs - 4);
      g.strokeStyle = rgb(RED, 0.55 + 0.45 * pu); g.lineWidth = 2;
      const r = cs * (0.46 - 0.1 * pu), l = cs * 0.16; g.beginPath();
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(p.x + u * r, p.y + v * (r - l)); g.lineTo(p.x + u * r, p.y + v * r); g.lineTo(p.x + u * (r - l), p.y + v * r); } g.stroke();
    }

    if (s.vs) for (const j of s.vs.jams) for (const i of j.cells) { if (s.board[i]) continue; const p = this.center(i), pu = 0.5 + 0.5 * Math.sin(this.t * 20); g.fillStyle = `rgba(178,90,255,${0.25 + 0.35 * pu})`; g.fillRect(p.x - cs / 2 + 2, p.y - cs / 2 + 2, cs - 4, cs - 4); g.strokeStyle = '#e3b8ff'; g.lineWidth = 2.5; g.strokeRect(p.x - cs * 0.4, p.y - cs * 0.4, cs * 0.8, cs * 0.8); }
    // 置いた位置の予告と、揃う列の強調
    const d = this.drag; let hot: Set<number> | null = null;
    if (d?.cell) {
      const l = e.preview(d.piece.cells, d.cell.x, d.cell.y);
      if (l.rows.length + l.cols.length) { hot = new Set(); l.rows.forEach(y => { for (let x = 0; x < N; x++) hot!.add(y * N + x); }); l.cols.forEach(x => { for (let y = 0; y < N; y++) hot!.add(y * N + x); }); }
    }
    if (this.dead) this.dead += dt;
    for (let i = 0; i < 64; i++) {
      const c = s.board[i]; if (!c) continue;
      const p = this.center(i); let k = 1, dy = 0, sq = 0;
      const lt = this.land.get(i); if (lt !== undefined) { const n = lt + dt * 5; if (n >= 1) this.land.delete(i); else { this.land.set(i, n); const w = Math.sin(n * Math.PI * 3) * (1 - n); sq = w * (this.spr.pop ? 0.26 : 0.13); k = 1 + 0.06 * w; } }
      const st = this.spawn.get(i); if (st !== undefined) { const n = st + dt * 3.2; if (n >= 1) this.spawn.delete(i); else { this.spawn.set(i, n); k = n < 0.6 ? (n / 0.6) * 1.2 : 1.2 - ((n - 0.6) / 0.4) * 0.2; } }
      const bl = (this.t * 0.23 + i * 0.377) % 1 < 0.035, mood: Mood = this.dead ? 3 : hot?.has(i) || awake ? 2 : bl ? 1 : danger > 0.5 ? 3 : 0;
      if (hot?.has(i)) dy = -Math.abs(Math.sin(this.t * 13 + (i % N) * 0.5 + ((i / N) | 0) * 0.5)) * cs * 0.07;
      this.cell(c, p.x, p.y + dy, cs * k, 1, mood, sq);
      if (c.k === 'erode') { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.16 + 0.14 * Math.sin(this.t * 3 + i * 1.7); g.drawImage(this.spr.glow(RED), p.x - cs * 0.6, p.y - cs * 0.6, cs * 1.2, cs * 1.2); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      if (hot?.has(i)) { g.fillStyle = hot.size > 8 ? hsl(this.t * 300 + i * 9, 0.32 + 0.14 * Math.sin(this.t * 14), 75) : `rgba(255,255,255,${0.3 + 0.2 * Math.sin(this.t * 14)})`; round(g, p.x - cs / 2 + 1, p.y - cs / 2 + 1 + dy, cs - 2, cs - 2, this.spr.pop ? cs * 0.28 : 2); g.fill(); }
      if (this.dead) { const n = Math.max(0, Math.min(1, this.dead * 2.2 - (7 - ((i / N) | 0)) * 0.12)); g.fillStyle = `rgba(18,4,10,${n * 0.74})`; g.fillRect(p.x - cs / 2, p.y - cs / 2, cs, cs); }
    }
    if (d?.cell) for (const [x, y] of d.piece.cells) { const p = this.center((d.cell.y + y) * N + d.cell.x + x); this.cell({ c: d.piece.c, k: 'n' }, p.x, p.y, cs, 0.45); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.5; round(g, p.x - cs / 2 + 2, p.y - cs / 2 + 2, cs - 4, cs - 4, this.spr.pop ? cs * 0.26 : 2); g.stroke(); }

    this.drawPops(dt, awake); this.drawAim(e); this.drawTray(dt, e); this.drawRival(real); if (this.jamming) this.drawJam(); this.drawFx(dt);

    if (d) {
      d.grow = Math.min(1, d.grow + dt * 9);
      const o = this.dragOrigin(d), z = size(d.piece.cells), q = this.slotScale(d.piece) / cs, k = q + (1 - q) * d.grow, mx = o.x + (z.w * cs) / 2, my = o.y + (z.h * cs) / 2;
      this.piece(d.piece, mx, my, cs * k * (this.hotNow ? 1.03 + 0.03 * Math.sin(this.t * 22) : 1), 1, true, 2);
    }
    // 画面外周の赤い点滅
    const calm = this.calm ? 0.45 : 1, last = s.timeLeft !== null && s.timeLeft < 15 && !s.over ? 0.35 : 0;
    const v = Math.max(danger > 0.15 ? (0.25 + danger * 0.75) * (0.35 + 0.65 * this.heartPulse) : 0, last * (0.4 + 0.6 * this.heartPulse)) * calm;
    this.heartPulse = Math.max(0, this.heartPulse - dt * 2.4);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (v > 0.01) { g.globalAlpha = Math.min(1, v); g.drawImage(this.vig, 0, 0, this.W, this.H); g.globalAlpha = 1; }
    // 加算で重ね、スローモーション中でも実時間で消えるので灰色に濁らない
    if (this.flash > 0.01) { g.globalCompositeOperation = 'lighter'; g.fillStyle = rgb(this.flashC, Math.min(0.6, this.flash * 0.7)); g.fillRect(0, 0, this.W, this.H); g.globalCompositeOperation = 'source-over'; this.flash *= Math.pow(0.00004, real); if (this.flash < 0.03) this.flash = 0; }
  }

  private cell(c: Cell, x: number, y: number, s: number, a: number, mood: Mood = 0, sq = 0) {
    const g = this.g; if (a < 1) g.globalAlpha = a;
    g.drawImage(this.spr.block(this.L.cs * this.dpr, c.c, c.k, c.hp, mood), x - (s * (1 + sq)) / 2, y + s / 2 - s * (1 - sq), s * (1 + sq), s * (1 - sq));
    if (a < 1) g.globalAlpha = 1;
  }
  private piece(p: Piece, cx: number, cy: number, s: number, a: number, glow = false, mood: Mood = 0) {
    const g = this.g, z = size(p.cells as Cells), x0 = cx - (z.w * s) / 2, y0 = cy - (z.h * s) / 2;
    if (glow && !this.light) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45; p.cells.forEach(([x, y]) => g.drawImage(this.spr.glow(this.spr.col(p.c)), x0 + (x - 0.5) * s, y0 + (y - 0.5) * s, s * 2, s * 2)); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    p.cells.forEach(([x, y], i) => this.cell({ c: p.c, k: p.sp?.i === i ? p.sp.k : 'n' }, x0 + (x + 0.5) * s, y0 + (y + 0.5) * s, s, a, mood));
  }
  private frame(b: Rect, rb: boolean, ice: boolean, danger: number) {
    const g = this.g, f = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    if (rb) for (let k = 0; k <= 6; k++) f.addColorStop(k / 6, hsl(this.t * 160 + k * 60));
    else if (ice) { f.addColorStop(0, '#c9f6ff'); f.addColorStop(0.5, '#3cc8ff'); f.addColorStop(1, '#e4fbff'); }
    else if (danger > 0.3) { f.addColorStop(0, '#ff4a5e'); f.addColorStop(1, '#a01030'); }
    else { f.addColorStop(0, '#39c8ff'); f.addColorStop(0.5, '#3b57d8'); f.addColorStop(1, '#a35bff'); }
    if (this.light) { const o = (n: number) => round(g, b.x - n, b.y - n, b.w + 2 * n, b.h + 2 * n, 10 + n); g.lineWidth = 9; g.strokeStyle = 'rgba(120,60,150,.22)'; g.save(); g.translate(0, 3); o(3); g.stroke(); g.restore(); g.strokeStyle = '#fff'; g.lineWidth = 6; o(2.5); g.stroke(); if (rb || ice || danger > 0.3) { g.strokeStyle = f; g.lineWidth = 3.5; o(2.5); g.stroke(); } return; }
    g.strokeStyle = f; g.globalCompositeOperation = 'lighter';
    g.globalAlpha = rb ? 0.4 : 0.22; g.lineWidth = 9; g.strokeRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2);
    g.globalAlpha = 1; g.lineWidth = 2; g.strokeRect(b.x - 1, b.y - 1, b.w + 2, b.h + 2); g.globalCompositeOperation = 'source-over';
  }

  /** 侵食ゲージとコンボ、発動中の効果 */
  private drawBar(e: Engine, r: Rect, danger: number) {
    const g = this.g, s = e.s, gy = r.y + r.h - 9, fz = s.freezeT > 0, aw = s.awakenT > 0, dl = s.mode === 'daily';
    const f = Math.max(0, Math.min(1, 1 - (dl ? s.erodeT - 1 : s.erodeT) / s.erodeMax));
    const lt = this.light, FONT = this.font; if (lt) { g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#fff'; }
    const word = (w: string, X: number, c: string) => { if (lt) g.strokeText(w, X, ty); g.fillStyle = c; g.fillText(w, X, ty); };
    g.fillStyle = lt ? 'rgba(110,60,140,.25)' : 'rgba(6,10,30,.9)'; g.fillRect(r.x, gy, r.w, 6);
    const near = !fz && !aw && s.erodeT < WARN_TIME && !dl;
    if (aw) { const h = g.createLinearGradient(r.x, 0, r.x + r.w, 0); for (let k = 0; k <= 6; k++) h.addColorStop(k / 6, hsl(this.t * 200 + k * 60)); g.fillStyle = h; g.fillRect(r.x, gy, (r.w * s.awakenT) / 15, 6); }
    else if (dl) { const n = s.erodeMoves; for (let k = 0; k < n; k++) { g.fillStyle = k < n - s.erodeT + 1 ? '#ff3248' : 'rgba(255,50,72,.2)'; g.fillRect(r.x + (k * r.w) / n + 1, gy, r.w / n - 2, 6); } }
    else { g.fillStyle = fz ? '#7fe3ff' : near && Math.sin(this.t * 18) > 0 ? '#ffb3a8' : '#ff3248'; g.fillRect(r.x, gy, r.w * f, 6); g.globalAlpha = 0.6; if (!lt) g.globalCompositeOperation = 'lighter'; g.drawImage(this.spr.glow(fz ? ICE : RED), r.x + r.w * f - 16, gy - 13, 32, 32); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    g.textBaseline = 'middle'; const ty = gy - 10; g.textAlign = 'left';
    if (s.combo > 0) {
      g.font = `800 17px ${FONT}`; g.fillStyle = s.combo >= 5 ? hsl(this.t * 220, 1, lt ? 50 : 68) : lt ? '#f0569a' : '#ffd76a'; const w = s.combo + ' COMBO'; word(w, r.x, g.fillStyle as string); let x = r.x + g.measureText(w).width + 10;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x, ty, 3.4, 0, 7); g.fillStyle = k < s.grace ? (lt ? '#f0569a' : '#ffd76a') : lt ? 'rgba(240,86,154,.25)' : 'rgba(255,215,106,.22)'; g.fill(); x += 11; }
    } else if (danger > 0.3) { g.font = `700 15px ${FONT}`; g.fillStyle = rgb(RED, 0.6 + 0.4 * this.heartPulse); word('DANGER', r.x, g.fillStyle as string); }
    g.textAlign = 'right'; g.font = `700 15px ${FONT}`; let x = r.x + r.w;
    const tag = (w: string, c: string) => { word(w, x, c); x -= g.measureText(w).width + 12; };
    if (s.overT > 0) tag('×3 ' + Math.ceil(s.overT), lt ? '#f08a00' : '#ffc84f');
    if (aw) tag('AWAKE ' + Math.ceil(s.awakenT), hsl(this.t * 220, 1, lt ? 48 : 72)); else if (fz) tag('FREEZE ' + Math.ceil(s.freezeT), lt ? '#1398cf' : '#9be9ff');
    if (s.vs?.pend) tag('おじゃま ' + s.vs.pend, lt ? '#e02c58' : '#ff6a7a'); else if (!s.overT && !aw && !fz && !dl && !s.vs) tag('LV ' + s.level, lt ? '#7a559c' : '#8c9ccf');
  }

  private drawTray(dt: number, e: Engine) {
    this.trayIn = Math.min(1, this.trayIn + dt * 3.4);
    const g = this.g;
    e.s.tray.forEach((p, i) => {
      const r = this.slotRect(i), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      if (!p || this.drag?.slot === i) return;
      const sc = this.slotScale(p);
      if (this.flies.some(f => f.slot === i)) return;
      const n = Math.max(0, Math.min(1, this.trayIn * 1.6 - i * 0.2)), k = n < 1 ? 1 - Math.pow(1 - n, 3) : 1;
      const ok = e.canFit(p.cells);
      g.save(); g.translate(cx, cy + (1 - k) * 40);
      if (this.rot[i] > 0) { this.rot[i] = Math.max(0, this.rot[i] - dt * 7); g.rotate((-Math.PI / 2) * this.rot[i] * this.rot[i]); }
      this.piece(p, 0, 0, sc * (0.6 + 0.4 * k), (ok ? 1 : 0.28) * k, ok, !ok ? 3 : (this.t * 0.21 + i * 0.31) % 1 < 0.04 ? 1 : 0); g.restore();
    });
    this.flies = this.flies.filter(f => {
      f.t += dt * 5.5; const p = e.s.tray[f.slot]; if (f.t >= 1 || !p) return false;
      const sc = this.slotScale(p), r = this.slotRect(f.slot), z = size(f.piece.cells), { cs } = this.L, u = 1 - Math.pow(1 - f.t, 3);
      this.piece(f.piece, f.x + (z.w * cs) / 2 + (r.x + r.w / 2 - f.x - (z.w * cs) / 2) * u, f.y + (z.h * cs) / 2 + (r.y + r.h / 2 - f.y - (z.h * cs) / 2) * u, cs + (sc - cs) * u, 1, true); return true;
    });
  }
  /** 相手の盤面。小さくても状況が分かるよう、危険度・覚醒を枠の色で見せる */
  private drawRival(real: number) {
    const g = this.g, r = this.L.rival, v = this.rival; if (!v) return;
    const c = r.w / N, sh = this.rivalShake * 6; this.rivalShake = Math.max(0, this.rivalShake - real * 4);
    g.save(); g.translate(Math.sin(this.t * 70) * sh, Math.cos(this.t * 83) * sh * 0.6);
    g.drawImage(this.boardBg, r.x, r.y, r.w, r.h);
    v.board.forEach((q, i) => {
      const x = r.x + ((i % N) + 0.5) * c, y = r.y + (((i / N) | 0) + 0.5) * c, was = this.rivalPrev[i];
      if (was && !q) this.emit(x, y, was.k === 'erode' || was.k === 'curse' ? RED : this.spr.col(was.c), 2, 90, { shard: true, r: Math.max(2, c * 0.2), life: 0.5 });
      if (q) this.cell(q, x, y, c, 1, v.danger > 50 ? 3 : v.awake ? 2 : 0);
    });
    this.rivalPrev = v.board;
    if (v.ko === v.rd && v.rd) { g.fillStyle = 'rgba(20,4,14,.6)'; g.fillRect(r.x, r.y, r.w, r.h); }
    g.strokeStyle = v.awake ? hsl(this.t * 200) : v.danger > 50 ? '#ff4a5e' : this.light ? '#fff' : '#5b78e8'; g.lineWidth = 3; round(g, r.x - 1.5, r.y - 1.5, r.w + 3, r.h + 3, this.light ? 6 : 1); g.stroke(); g.restore();
  }
  /** JAM：自分の盤面の上に相手の盤面を大きく開き、置く場所を選ぶ */
  private drawJam() {
    const g = this.g, { board: b, cs } = this.L, v = this.rival; if (!v) return;
    g.fillStyle = this.light ? 'rgba(74,30,120,.55)' : 'rgba(20,4,40,.72)'; g.fillRect(b.x, b.y, b.w, b.h); g.globalAlpha = 0.93; g.drawImage(this.boardBg, b.x, b.y, b.w, b.h); g.globalAlpha = 1;
    v.board.forEach((q, i) => { if (q) { const p = this.center(i); this.cell(q, p.x, p.y, cs * 0.94, 1, 3); } });
    const pu = 0.5 + 0.5 * Math.sin(this.t * 9);
    for (const i of jamArea(this.aim ?? 27)) { const p = this.center(i), bad = !!v.board[i]; g.fillStyle = bad ? 'rgba(120,120,140,.5)' : `rgba(190,90,255,${0.45 + 0.3 * pu})`; g.fillRect(p.x - cs / 2 + 1, p.y - cs / 2 + 1, cs - 2, cs - 2); g.strokeStyle = bad ? '#aaa' : '#fff'; g.lineWidth = 2.5; g.strokeRect(p.x - cs / 2 + 2, p.y - cs / 2 + 2, cs - 4, cs - 4); }
    g.strokeStyle = '#c878ff'; g.lineWidth = 5; round(g, b.x - 2, b.y - 2, b.w + 4, b.h + 4, this.light ? 12 : 2); g.stroke();
  }
  private drawAim(e: Engine) {
    if (!this.aiming) return;
    const g = this.g, { board: b, cs } = this.L;
    g.fillStyle = 'rgba(4,10,34,.35)'; g.fillRect(b.x, b.y, b.w, b.h);
    const a = e.area(this.aim ?? 27), p = this.center(a[4]), r = cs * 1.5, pu = Math.sin(this.t * 8) * 3;
    g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(60,150,255,.32)'; g.fillRect(p.x - r, p.y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over';
    g.strokeStyle = '#d6f0ff'; g.lineWidth = 3; g.strokeRect(p.x - r - pu, p.y - r - pu, (r + pu) * 2, (r + pu) * 2);
    g.beginPath(); g.arc(p.x, p.y, cs * 0.4, this.t * 3, this.t * 3 + 4.4); g.moveTo(p.x - cs * 0.7, p.y); g.lineTo(p.x + cs * 0.7, p.y); g.moveTo(p.x, p.y - cs * 0.7); g.lineTo(p.x, p.y + cs * 0.7); g.lineWidth = 2; g.stroke();
  }
  private drawPops(dt: number, awake: boolean) {
    const g = this.g, { cs } = this.L;
    this.pops = this.pops.filter(p => {
      p.t += dt; const c = this.center(p.i);
      if (p.t < 0) { this.cell(p.cell, c.x, c.y, cs * 1.04, 1, 2); return true; }
      const u = p.t / p.dur;
      if (!p.burst) { p.burst = true; const col = p.cell.k === 'erode' ? RED : p.cell.k === 'curse' ? ([190, 160, 255] as RGB) : awake ? HUES[p.i % 7] : this.spr.col(p.cell.c); this.emit(c.x, c.y, col, awake ? 10 : 7, awake ? 380 : 290, { shard: true, r: cs * 0.14, life: 0.9 }); this.emit(c.x, c.y, col, awake ? 4 : 3, 190, { r: 5.5 }); }
      if (u >= 1) return false;
      this.cell(p.cell, c.x, c.y, cs * (1.04 + u * 0.42), 1 - u, 2);
      g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,255,255,${(1 - u) * 0.75})`; const q = cs * (1 - u * 0.5); round(g, c.x - q / 2, c.y - q / 2, q, q, this.spr.pop ? q * 0.3 : 1); g.fill(); g.globalCompositeOperation = 'source-over'; return true;
    });
  }
  private drawFx(dt: number) {
    const g = this.g, { board: b, cs } = this.L; g.globalCompositeOperation = 'lighter';
    this.beams = this.beams.filter(m => {
      m.life -= dt; if (m.life <= 0) return false; const u = 1 - m.life / 0.45, w = cs * (1 - u) * 0.95, e = b.w * 0.18 * u;
      const f = m.row ? g.createLinearGradient(b.x - e, 0, b.x + b.w + e, 0) : g.createLinearGradient(0, b.y - e, 0, b.y + b.h + e), h = Math.min(0.98, u * 1.5);
      f.addColorStop(0, rgb(m.c, 0)); f.addColorStop(Math.max(0.01, h - 0.01) * 0.98, rgb(m.c, 0.6 * (1 - u))); f.addColorStop(Math.max(0.02, h * 0.98), rgb(WHITE, 1 - u * 0.6)); f.addColorStop(1, rgb(m.c, 0.25 * (1 - u)));
      g.fillStyle = f; if (m.row) g.fillRect(b.x - e, b.y + (m.k + 0.5) * cs - w / 2, b.w + e * 2, w); else g.fillRect(b.x + (m.k + 0.5) * cs - w / 2, b.y - e, w, b.h + e * 2); return true;
    });
    const base: GlobalCompositeOperation = this.light ? 'source-over' : 'lighter'; g.globalCompositeOperation = base;
    this.rings = this.rings.filter(r => { r.life -= dt; if (r.life <= 0) return false; const u = 1 - r.life / r.max; g.strokeStyle = rgb(r.c, (1 - u) * 0.9); g.lineWidth = r.w * (1 - u) + 0.5; g.beginPath(); g.arc(r.x, r.y, r.r * (1 - Math.pow(1 - u, 3)), 0, 7); g.stroke(); return true; });
    this.bolts = this.bolts.filter(z => { z.life -= dt; if (z.life <= 0) return false; const u = z.life / z.max; for (const [w, a] of [[9, 0.25], [2.5, 1]]) { g.strokeStyle = rgb(z.c, a * u); g.lineWidth = w; g.beginPath(); z.p.forEach(([x, y], i) => (i ? g.lineTo(x + (Math.random() - 0.5) * 5, y + (Math.random() - 0.5) * 5) : g.moveTo(x, y))); g.stroke(); } return true; });
    for (const p of this.parts) {
      if (!p.on) continue; p.life -= dt; if (p.life <= 0) { p.on = false; continue; }
      p.vy += p.g * dt; p.vx *= 1 - 1.4 * dt; p.x += p.vx * dt; p.y += p.vy * dt; const u = p.life / p.max;
      if (p.shard && (this.light || this.spr.pop)) { p.a += p.va * 0.5 * dt; g.fillStyle = rgb(p.c, Math.min(1, u * 1.8)); const q = p.r * (0.5 + u * 0.6); if (p.va > 4) star(g, p.x, p.y, q * 1.5, p.a); else if (p.va < -4) heart(g, p.x, p.y, q); else { g.beginPath(); g.arc(p.x, p.y, q * 0.7, 0, 7); g.fill(); } }
      else if (p.shard) { p.a += p.va * dt; const c = Math.cos(p.a) * p.r, s = Math.sin(p.a) * p.r; g.fillStyle = rgb(p.c, u); g.beginPath(); g.moveTo(p.x + c, p.y + s); g.lineTo(p.x - s * 0.8, p.y + c * 0.8); g.lineTo(p.x - c * 0.7, p.y - s * 0.7); g.fill(); }
      else { const r = p.r * 2.4 * u + 1; g.globalAlpha = u; g.drawImage(this.spr.glow(p.c), p.x - r, p.y - r, r * 2, r * 2); g.globalAlpha = 1; }
    }
    this.orbs = this.orbs.filter(o => {
      o.t += dt * 1.9; if (o.t < 0) return true;
      if (o.t >= 1) { this.emit(o.tx, o.ty, o.c, 3, 130, { r: 3, life: 0.35 }); if (o.hit) { this.ring(o.tx, o.ty, 26, o.c, 0.35, 4); if (o.hit === 'foe') this.rivalShake = 1; else this.bump(4); } else this.onOrb?.(this.orbN++); return false; }
      for (let k = 0; k < 4; k++) { const u = Math.max(0, o.t - k * 0.035), q = u * u * (1.6 - 0.6 * u), i = 1 - q, x = i * i * o.x + 2 * i * q * o.mx + q * q * o.tx, y = i * i * o.y + 2 * i * q * o.my + q * q * o.ty, r = (this.light ? 6 : 13) * (1 - k * 0.2); if (this.light) { g.fillStyle = rgb(o.c, 1 - k * 0.25); if (k) { g.beginPath(); g.arc(x, y, r * 0.7, 0, 7); g.fill(); } else star(g, x, y, r * 1.4, o.t * 9); } else { g.globalAlpha = 1 - k * 0.24; g.drawImage(this.spr.glow(o.c), x - r, y - r, r * 2, r * 2); } }
      g.globalAlpha = 1; return true;
    });
    const FONT = this.font, edge = this.light || this.spr.pop ? '#4a2468' : 'rgba(3,6,22,.85)';
    g.globalCompositeOperation = 'source-over'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    this.texts = this.texts.filter(t => { t.life -= dt; if (t.life <= 0) return false; const u = 1 - t.life / t.max; if (t.praise >= 0) { this.drawPraise(t, u, FONT, edge); return true; } const k = u < 0.15 ? 0.6 + (u / 0.15) * 0.55 : Math.max(1, 1.15 - (u - 0.15)); g.globalAlpha = Math.min(1, (1 - u) * 2.5); g.font = `800 ${t.size * k}px ${FONT}`; const y = t.y - u * 38; g.strokeStyle = edge; g.lineWidth = 6; g.strokeText(t.s, t.x, y); g.fillStyle = t.rainbow ? hsl(this.t * 420, 1, 72) : t.c; g.fillText(t.s, t.x, y); g.globalAlpha = 1; return true; });
  }
  /** ほめ言葉：1文字ずつ跳ねて入り、ふくらんで消える */
  private drawPraise(t: Text, u: number, font: string, edge: string) {
    const g = this.g, sec = u * t.max, out = Math.max(0, (u - 0.8) / 0.2); g.font = `800 ${t.size}px ${font}`;
    const ch = [...t.s], ws = ch.map(c => g.measureText(c).width), W = ws.reduce((a, b) => a + b, 0), fit = Math.min(1, (this.L.board.w * 0.94) / W), [hi, lo] = PRAISE_C[t.praise];
    g.save(); g.translate(t.x, t.y - out * 24); g.rotate(-0.06); g.scale(fit * (1 + out * 0.3), fit * (1 + out * 0.3)); g.globalAlpha = 1 - out;
    const f = g.createLinearGradient(0, -t.size * 0.45, 0, t.size * 0.45); f.addColorStop(0, hi); f.addColorStop(1, lo);
    for (const pass of [0, 1]) { let x = -W / 2; ch.forEach((c, i) => { const q = Math.max(0, Math.min(1, (sec - i * 0.028) / 0.24)), z = q <= 0 ? 0 : q < 0.55 ? (q / 0.55) * 1.45 : 1.45 - ((q - 0.55) / 0.45) * 0.45; if (z > 0) { g.save(); g.translate(x + ws[i] / 2, Math.sin(sec * 9 + i * 0.8) * t.size * 0.045); g.scale(z, z); if (!pass) { g.strokeStyle = edge; g.lineWidth = t.size * 0.24; g.strokeText(c, 0, t.size * 0.05); g.strokeStyle = '#fff'; g.lineWidth = t.size * 0.09; g.strokeText(c, 0, 0); } else { g.fillStyle = t.rainbow ? hsl(this.t * 300 + i * 45, 1, 62) : f; g.fillText(c, 0, 0); } g.restore(); } x += ws[i]; }); }
    g.restore();
  }
}
