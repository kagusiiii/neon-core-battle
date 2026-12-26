import { sound } from '../audio/audio';
import { Renderer, type Drag } from '../render/renderer';
import type { Snap } from '../net/types';
import { idx, N } from './engine';
import { VsEngine } from './vs';
import { size } from './shapes';
import type { GameEvent, Skill } from './types';

export interface Hud { energy: number; can: number; aiming: string; stuck: number; elapsed: number; rescueState: 0 | 1 | 2; rescue: number; paused: boolean; count: number; foeEnergy: number; foePend: number; foeCombo: number }
export type CutKind = 'awaken' | 'limit' | 'last' | 'record' | 'chaos' | 'clear' | 'time' | 'win' | 'lose';
export interface Cut { id: number; kind: CutKind; text: string; sub?: string }
export interface Hooks { tick(dt: number): void; jam(at: number): void; changed(): void; over(): void; live(): boolean }
export const SKILLS: Skill[] = ['break', 'jam', 'reverse', 'over'];

/** 時間・入力・演出をまとめ、Engine と描画と音をつなぐ */
export class Game {
  r: Renderer; e: VsEngine | null = null; paused = false; private count = 0; private done = false; private hidAt = 0;
  hud: Hud | null = null; cut: Cut | null = null;
  private subs = new Set<() => void>(); private cutQ: Cut[] = []; private cutT = 0; private cutId = 0;
  private raf = 0; private stopT = 0; private hot = 0;
  private last = 0; private slow = 0; private beat = 0; private danger = 0;
  
  private ptr: { id: number; slot: number; x0: number; y0: number; t0: number; touch: boolean; moved: boolean } | null = null;
  coreEl: HTMLElement | null = null; sheet = false;

  constructor(private cv: HTMLCanvasElement, private inner: HTMLElement, skin: string, private hooks: Hooks) {
    this.r = new Renderer(cv, skin);
    this.r.onOrb = n => { sound.orb(n); };
    this.fit();
    window.addEventListener('resize', this.fit);
    window.addEventListener('orientationchange', this.fit);
    cv.addEventListener('pointerdown', this.down); cv.addEventListener('pointermove', this.move);
    cv.addEventListener('pointerup', this.up); cv.addEventListener('pointercancel', this.cancel);
    cv.addEventListener('contextmenu', this.ctx); cv.addEventListener('wheel', this.wheel, { passive: true });
    window.addEventListener('keydown', this.key);
    document.addEventListener('visibilitychange', this.vis); window.addEventListener('pagehide', this.vis);
    this.raf = requestAnimationFrame(this.frame);
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.fit); window.removeEventListener('orientationchange', this.fit);
    const c = this.cv; c.removeEventListener('pointerdown', this.down); c.removeEventListener('pointermove', this.move); c.removeEventListener('pointerup', this.up); c.removeEventListener('pointercancel', this.cancel); c.removeEventListener('contextmenu', this.ctx); c.removeEventListener('wheel', this.wheel);
    window.removeEventListener('keydown', this.key); document.removeEventListener('visibilitychange', this.vis); window.removeEventListener('pagehide', this.vis);
  }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private ping() { this.subs.forEach(f => f()); }
  fit = () => {
    const b = this.inner.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
    this.cancel(); this.r.iw = b.width; this.r.ih = b.height; this.r.resize(W, H, { x: b.left, y: b.top, w: b.width, h: b.height }); this.ping();
  };

  // ---------- 進行 ----------
  start(seed: number) {
    this.e = VsEngine.start(seed); this.e.drain(); this.count = 3.6; this.done = false;
    this.cut = null; this.cutQ = []; this.slow = 0; this.danger = 0; this.paused = false; this.r.reset(); this.sync(true);
  }
  stop() { this.cancel(); this.e = null; this.r.rival = null; this.hud = null; this.cut = null; this.cutQ = []; this.ping(); }
  get playing() { return !!this.e && !this.done && this.count <= 0; }
  pause(p: boolean) { if (!this.e || this.done || this.hooks.live()) return; this.paused = p; if (p) this.cancel(); this.sync(); }
  /** 勝敗が決まったあとの演出 */
  finish(win: boolean | null) {
    this.done = true; this.cancel(); this.danger = 0; sound.danger = 0; sound.mood = 0;
    if (win) { this.r.celebrate(); sound.record(); this.show('win', 'WIN'); } else if (win === null) this.show('time', 'DRAW'); else this.show('lose', 'LOSE');
  }
  rival(v: Snap | null) { this.r.rival = v; }
  /** 通信から届いたおじゃまを、演出ごと反映する */
  hit(n: number) { this.e?.receive(n); }
  hitJam(at: number) { this.e?.receiveJam(at); }
  /** 対戦の時間は、演出のスローや処理落ちに左右されず実時間で進める */
  private advance(sec: number) {
    const e = this.e!; for (let t = Math.min(sec, 12); t > 0.0005 && !e.s.over; t -= 0.05) e.tick(Math.min(0.05, t));
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const raw = (now - this.last) / 1000; this.last = now;
    if (document.hidden) return;
    const dt = Math.min(0.05, Math.max(0, raw)); if (raw < 0.2) this.r.watch(raw);
    const e = this.e;
    if (!e) {
      sound.mood = 0; sound.danger = 0; let c = null;
      if (this.coreEl) { const b = this.coreEl.getBoundingClientRect(); c = { x: b.left + b.width / 2, y: b.top + b.height / 2, r: Math.min(b.width, b.height) / 2 / 1.3 }; }
      this.r.menu(dt, c, this.sheet); return;
    }
    let ts = 1;
    if (this.slow > 0) { this.slow -= dt; ts = 0.4; }
    if (this.stopT > 0) { this.stopT -= dt; ts = 0.03; } // 消した瞬間の一瞬の溜め（見た目だけ）
    if (this.ptr && this.ptr.touch && !this.ptr.moved && now - this.ptr.t0 > 170) this.begin();
    const sec = Math.min(12, Math.max(0, raw));
    if (this.count > 0 && !this.paused) { const a = Math.ceil(this.count); this.count -= sec; const b = Math.ceil(this.count); if (a !== b && b <= 3) { sound.count(b <= 0); this.show('time', b > 0 ? String(b) : 'GO!'); } }
    else if (!this.paused && !this.done) { this.advance(sec); this.flush(); this.ambient(dt); }
    if (!this.paused) this.hooks.tick(sec);
    if (!this.e) return;
    if (this.cut && (this.cutT -= dt) <= 0) { this.cut = this.cutQ.shift() ?? null; this.cutT = 1.1; this.ping(); }
    if (this.r.drag) this.snap();
    this.r.game(this.paused ? 0 : dt * ts, dt, e, this.danger);
    this.sync();
  };

  /** 心臓音・警告音・BGMの緊迫度 */
  private ambient(dt: number) {
    const e = this.e!, s = e.s, target = s.awakenT > 0 ? 0 : s.stuck ? 1 : e.danger();
    this.danger += (target - this.danger) * Math.min(1, dt * 4);
    sound.mood = s.awakenT > 0 ? 2 : 1; sound.danger = this.danger;
    this.beat -= dt;
    if (this.danger > 0.2 && this.beat <= 0) { this.beat = 1.1 - this.danger * 0.68; this.r.heartPulse = 1; sound.heart(this.danger); }
  }
  private show(kind: CutKind, text: string, sub?: string) {
    const c = { id: ++this.cutId, kind, text, sub }, major = kind === 'awaken' || kind === 'last' || kind === 'win' || kind === 'lose' || kind === 'clear', now = kind === 'win' || kind === 'lose' || kind === 'time'; if (now) { this.cut = null; this.cutQ = []; }
    if (!this.cut || (this.cut.kind === 'chaos' || this.cut.kind === 'time')) { this.cut = c; this.cutT = kind === 'time' ? 0.85 : major ? 1.3 : 0.95; } else if (this.cutQ.length < 3 && kind !== 'chaos') this.cutQ.push(c);
    this.ping();
  }

  private flush() {
    const e = this.e!;
    for (const ev of e.drain()) {
      this.r.handle(ev, e); this.sfx(ev);
      if (ev.t === 'clear' && (ev.n >= 3 || ev.gone.length >= 22)) this.slow = 0.35;
      if (ev.t === 'clear' && ev.cause === 'line' && !this.r.calm) this.stopT = Math.min(0.11, 0.03 + ev.n * 0.02);
      if (ev.t === 'awaken') { this.slow = 0.6; this.show('awaken', '覚醒', 'おじゃま無効 15秒'); }
      if (ev.t === 'limitBreak') this.show('limit', 'LIMIT BREAK');
      if (ev.t === 'lastChance') { this.slow = 0.7; this.show('last', 'LAST CHANCE'); }
      if (ev.t === 'over') { this.cancel(); this.hooks.over(); }
    }
    this.hooks.changed();
  }
  private sfx(ev: GameEvent) {
    const e = this.e!;
    switch (ev.t) {
      case 'place': sound.place(); break;
      case 'clear': if (ev.cause === 'line' || ev.cause === 'auto') sound.clear(ev.n, ev.combo, e.s.awakenT > 0); break;
      case 'special': if (ev.k === 'bomb') sound.boom(); if (ev.k === 'bolt') sound.bolt(); if (ev.k === 'ice') sound.ice(); if (ev.k === 'rainbow') sound.rainbow(); break;
      case 'attack': if (ev.sent) sound.attack(ev.sent); if (ev.cancel) sound.blocked(); break; case 'incoming': sound.incoming(ev.n); break; case 'jamWarn': sound.alarm(); break; case 'jam': sound.erode(); break;
      case 'erode': sound.erode(); break; case 'blocked': sound.blocked(); break; case 'crack': sound.crack(); break;
      case 'energyFull': sound.full(); break; case 'skill': sound.skill(ev.k); break; case 'awaken': sound.awaken(); break;
      case 'limitBreak': sound.limit(); break; case 'allClear': sound.record(); break; case 'lastChance': sound.last(); break;
      case 'stuck': sound.alarm(); break; case 'over': sound.over(); break;
    }
  }

  private sync(force = false) {
    const e = this.e; if (!e) return; const s = e.s;
    const v = this.r.rival;
    const h: Hud = { energy: Math.round(s.energy), can: this.playing ? SKILLS.reduce((a, k, i) => a | (e.canUse(k) ? 1 << i : 0), 0) : 0, aiming: this.r.jamming ? 'jam' : this.r.aiming ? 'break' : '', stuck: s.stuck && !s.over ? Math.ceil(6 - s.vs!.stuckT) : 0, elapsed: Math.floor(s.time), rescue: Math.min(15, s.st.lines), rescueState: s.lastChanceUsed ? 2 : e.rescueReady() ? 1 : 0, paused: this.paused, count: Math.max(0, Math.ceil(this.count)), foeEnergy: v?.energy ?? 0, foePend: v?.pend ?? 0, foeCombo: v?.combo ?? 0 };
    const p = this.hud;
    if (force || !p || (Object.keys(h) as (keyof Hud)[]).some(k => h[k] !== p[k])) { this.hud = h; this.ping(); }
  }

  // ---------- 必殺技 ----------
  skill(k: Skill) {
    const e = this.e; if (!e || this.busy() || !e.canUse(k)) { sound.bad(); return; }
    if (k === 'break' || k === 'jam') { const on = k === 'break' ? this.r.aiming : this.r.jamming; this.cancel(); if (!on) { if (k === 'break') this.r.aiming = true; else this.r.jamming = true; } this.r.aim = null; sound.ui(); this.sync(); return; }
    this.cancel(); if (e.use(k)) this.flush(); this.sync();
  }
  private get picking() { return this.r.aiming || this.r.jamming; }

  // ---------- 入力 ----------
  private busy() { return !this.e || this.paused || this.done || this.count > 0 || !!this.e.s.over; }
  private cellAt(x: number, y: number) { const { board: b, cs } = this.r.L, a = Math.floor((x - b.x) / cs), c = Math.floor((y - b.y) / cs); return a < 0 || c < 0 || a >= N || c >= N ? null : idx(a, c); }
  private down = (ev: PointerEvent) => {
    sound.unlock(); if (this.busy()) return; ev.preventDefault();
    const x = ev.clientX, y = ev.clientY;
    if (this.picking) { const c = this.cellAt(x, y); if (c === null) { this.r.aiming = this.r.jamming = false; this.sync(); return; } this.r.aim = c; this.ptr = { id: ev.pointerId, slot: -1, x0: x, y0: y, t0: performance.now(), touch: false, moved: true }; this.capture(ev); return; }
    if (this.ptr) { if (this.r.drag && ev.pointerId !== this.ptr.id) this.turn(); return; } // 2本目の指で回転
    if (ev.button !== 0) return;
    const { tray, slot } = this.r.L;
    if (y < tray.y - 6 || y > tray.y + tray.h + 6 || x < tray.x || x >= tray.x + tray.w) return;
    const i = Math.min(2, Math.floor((x - tray.x) / slot)); if (!this.e!.s.tray[i]) return;
    this.ptr = { id: ev.pointerId, slot: i, x0: x, y0: y, t0: performance.now(), touch: ev.pointerType !== 'mouse', moved: false }; this.capture(ev);
  };
  private capture(ev: PointerEvent) { try { this.cv.setPointerCapture(ev.pointerId); } catch { /* 合成イベント */ } }
  private begin() {
    const p = this.ptr!, piece = this.e!.s.tray[p.slot]!; p.moved = true;
    const d: Drag = { slot: p.slot, piece, x: p.x0, y: p.y0, lift: this.lift(piece.cells, p.touch), cell: null, grow: 0 }; this.r.drag = d; sound.pick();
  }
  /** 指で隠れないよう、ピースの下端を指より上に出す */
  private lift(cells: [number, number][], touch: boolean) { return touch ? (size(cells).h * this.r.L.cs) / 2 + Math.max(34, this.r.L.cs * 0.95) : 0; }
  private move = (ev: PointerEvent) => {
    const p = this.ptr; if (!p || ev.pointerId !== p.id) return;
    if (p.slot < 0) { const c = this.cellAt(ev.clientX, ev.clientY); if (c !== null) this.r.aim = c; return; }
    if (!p.moved && Math.hypot(ev.clientX - p.x0, ev.clientY - p.y0) > (p.touch ? 9 : 4)) this.begin();
    const d = this.r.drag; if (d) { d.x = ev.clientX; d.y = ev.clientY; }
  };
  /** 最寄りのマスへ吸着。少しずれていても、隣に置けるなら寄せる */
  private snap() {
    const d = this.r.drag!, { board: b, cs } = this.r.L, o = this.r.dragOrigin(d), fx = (o.x - b.x) / cs, fy = (o.y - b.y) / cs, rx = Math.round(fx), ry = Math.round(fy);
    let best: { x: number; y: number } | null = null, bd = 0.86;
    for (let y = ry - 1; y <= ry + 1; y++) for (let x = rx - 1; x <= rx + 1; x++) { const m = Math.hypot(x - fx, y - fy) - (x === rx && y === ry ? 0.25 : 0); if (m < bd && this.e!.fits(d.piece.cells, x, y)) { bd = m; best = { x, y }; } }
    d.cell = best;
    const p = best ? this.e!.preview(d.piece.cells, best.x, best.y) : null, n = p ? p.rows.length + p.cols.length : 0;
    if (n !== this.hot) { this.hot = n; this.r.setHot(n); if (n) sound.hot(n); }
  }
  private up = (ev: PointerEvent) => {
    sound.unlock(); const p = this.ptr; if (!p || ev.pointerId !== p.id) return; this.ptr = null;
    if (this.busy()) { this.r.drag = null; return; }
    if (p.slot < 0) {
      const at = this.cellAt(ev.clientX, ev.clientY), jam = this.r.jamming; this.r.aiming = this.r.jamming = false;
      if (at !== null && this.e!.use(jam ? 'jam' : 'break', at)) { if (jam) this.hooks.jam(at); this.flush(); } else sound.bad();
      this.sync(); return;
    }
    const d = this.r.drag;
    if (!d) { if (this.e!.rotate(p.slot)) { this.r.spinTray(p.slot); sound.rotate(); } return; }
    d.x = ev.clientX; d.y = ev.clientY; this.snap(); this.r.drag = null; this.hot = 0; this.r.setHot(0);
    if (d.cell && this.e!.place(d.slot, d.cell.x, d.cell.y)) this.flush(); else { this.r.flyBack(d); sound.bad(); }
    this.sync();
  };
  private cancel = () => { this.ptr = null; this.hot = 0; this.r?.setHot(0); if (this.r?.drag) { this.r.flyBack(this.r.drag); this.r.drag = null; } if (this.r) this.r.aiming = this.r.jamming = false; };
  private turn() { const d = this.r.drag; if (!d || !this.e!.rotate(d.slot)) return; d.piece = this.e!.s.tray[d.slot]!; d.lift = this.lift(d.piece.cells, !!this.ptr?.touch); sound.rotate(); }
  private ctx = (ev: Event) => { ev.preventDefault(); this.turn(); };
  private wheelAt = 0;
  private wheel = (ev: WheelEvent) => { if (this.r.drag && ev.timeStamp - this.wheelAt > 160) { this.wheelAt = ev.timeStamp; this.turn(); } };
  private key = (ev: KeyboardEvent) => {
    if (!this.e) return;
    if (ev.key === 'r' || ev.key === 'R' || (ev.key === ' ' && this.r.drag)) { ev.preventDefault(); this.turn(); }
    if (ev.key === 'Escape' || ev.key === 'p') { if (this.picking) { this.r.aiming = this.r.jamming = false; this.sync(); } else this.pause(!this.paused); }
    const n = ['q', 'w', 'e', 't'].indexOf(ev.key); if (n >= 0 && !ev.repeat) this.skill(SKILLS[n]);
  };
  private vis = () => { if (document.hidden) { this.pause(true); this.cancel(); sound.suspend(); this.hidAt = performance.now(); } else { sound.resume(); if (this.hidAt) this.last = Math.max(this.last, performance.now() - 12000); } };
}
