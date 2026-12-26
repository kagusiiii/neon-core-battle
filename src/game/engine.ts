import { dailySpec, dayKey } from './daily';
import { step } from './rng';
import { rotatePiece, rotations, SHAPES, size, type Cells, type Shape } from './shapes';
import type { Cell, ChaosKind, GameEvent, Gone, Kind, Mode, OverReason, Piece, Skill, State } from './types';

export const N = 8;
export const COLORS = 6;
export const ENERGY_MAX = 100;
export const AWAKEN_COMBO = 6;
export const RESCUE_LINES = 15;
export const DANGER_FREE = 24;
export const WARN_TIME = 3;
const GRACE = 3;

/** 侵食の速さ。survival だけは時間、ほかは消した列数でレベルが上がる */
const ERODE: Record<Mode, { start: number; min: number; k: number }> = {
  classic: { start: 13, min: 3.6, k: 0.92 },
  survival: { start: 7, min: 2.4, k: 0.92 },
  time: { start: 9, min: 4, k: 0.93 },
  chaos: { start: 9, min: 2.8, k: 0.91 },
  daily: { start: Infinity, min: Infinity, k: 1 },
  vs: { start: 4, min: 4, k: 1 },
};
const SPECIAL_RATE: Record<Mode, number> = { classic: 0.13, survival: 0.2, time: 0.2, chaos: 0.28, daily: 0.16, vs: 0.16 };
export const CHAOS_EVERY = 17;
export const CHAOS_WARN = 2.5;

export const idx = (x: number, y: number) => y * N + x;

export function createState(mode: Mode, seed: number, today = dayKey()): State {
  const s: State = {
    mode, seed, rng: { p: seed ^ 0x51ab, e: seed ^ 0x9e37, x: seed ^ 0x3c6e },
    board: Array(N * N).fill(null), tray: [null, null, null], nextId: 1,
    score: 0, combo: 0, grace: 0, energy: 0,
    time: 0, timeLeft: mode === 'time' ? 120 : null, movesLeft: null, goal: null, dailyKey: null,
    erodeT: ERODE[mode].start, erodeMax: ERODE[mode].start, targets: [], level: 1, erodeMoves: 0,
    freezeT: 0, overT: 0, awakenT: 0,
    inDanger: false, lastChanceUsed: false, stuck: false, chaosT: CHAOS_EVERY, chaosNext: null, over: null, vs: null,
    st: { lines: 0, placed: 0, cells: 0, erode: 0, blocked: 0, maxCombo: 0, maxMulti: 0, skills: 0, awakens: 0, limitBreaks: 0, lastChances: 0, specials: 0, allClear: 0 },
  };
  if (mode === 'daily') {
    const d = dailySpec(today);
    s.seed = d.seed;
    s.rng = { p: d.seed ^ 0x51ab, e: d.seed ^ 0x9e37, x: d.seed ^ 0x3c6e };
    s.board = d.board; s.goal = d.goal; s.movesLeft = d.moves; s.erodeMoves = d.erodeEvery; s.dailyKey = today;
    // Infinity は JSON に保存できない
    s.erodeT = d.erodeEvery; s.erodeMax = d.erodeEvery;
  }
  return s;
}

export class Engine {
  events: GameEvent[] = [];
  constructor(public s: State) {
    if (s.tray.every(p => !p) && !s.over) this.refill();
    if (s.mode === 'daily' && !s.targets.length) this.pickTargets();
  }
  static create(mode: Mode, seed: number, today?: string) { return new Engine(createState(mode, seed, today)); }

  protected emit(e: GameEvent) { this.events.push(e); }
  drain() { const e = this.events; this.events = []; return e; }
  protected rnd(ch: 'p' | 'e' | 'x') { const [v, n] = step(this.s.rng[ch]); this.s.rng[ch] = n; return v; }

  // ---------- 判定 ----------
  fits(cells: Cells, ox: number, oy: number) {
    for (const [x, y] of cells) {
      const a = ox + x, b = oy + y;
      if (a < 0 || b < 0 || a >= N || b >= N || this.s.board[idx(a, b)]) return false;
    }
    return true;
  }
  /** どれかの向きで、どこかに置けるか */
  canFit(cells: Cells) {
    for (const r of rotations(cells)) {
      const z = size(r);
      for (let y = 0; y <= N - z.h; y++) for (let x = 0; x <= N - z.w; x++) if (this.fits(r, x, y)) return true;
    }
    return false;
  }
  anyMove() { return this.s.tray.some(p => p && this.canFit(p.cells)); }
  free() { return this.s.board.reduce((n, c) => n + (c ? 0 : 1), 0); }
  danger() { return Math.max(0, Math.min(1, (28 - this.free()) / 18)); }
  rescueReady() { return !this.s.lastChanceUsed && this.s.st.lines >= RESCUE_LINES; }
  /** 置いたときに揃う列（ドラッグ中のプレビュー用） */
  preview(cells: Cells, ox: number, oy: number) {
    const f = new Set(cells.map(([x, y]) => idx(ox + x, oy + y)));
    return this.fullLines(i => !!this.s.board[i] || f.has(i));
  }
  private fullLines(has: (i: number) => boolean) {
    const rows: number[] = [], cols: number[] = [];
    for (let a = 0; a < N; a++) {
      let r = true, c = true;
      for (let b = 0; b < N; b++) { if (!has(idx(b, a))) r = false; if (!has(idx(a, b))) c = false; }
      if (r) rows.push(a);
      if (c) cols.push(a);
    }
    return { rows, cols };
  }

  comboMult() { return 1 + 0.5 * Math.min(10, Math.max(0, this.s.combo - 1)); }
  mult() { return (this.s.awakenT > 0 ? 2 : 1) * (this.s.overT > 0 ? 3 : 1); }

  // ---------- 操作 ----------
  rotate(slot: number) {
    const p = this.s.tray[slot];
    if (!p || this.s.over) return false;
    this.s.tray[slot] = rotatePiece(p);
    return true;
  }

  place(slot: number, ox: number, oy: number) {
    const s = this.s, p = s.tray[slot];
    if (!p || s.over || !this.fits(p.cells, ox, oy)) return false;
    const cells = p.cells.map(([x, y], i) => {
      const at = idx(ox + x, oy + y);
      s.board[at] = { c: p.c, k: p.sp?.i === i ? p.sp.k : 'n' };
      return at;
    });
    s.tray[slot] = null;
    s.st.placed++;
    s.score += cells.length * this.mult();
    this.emit({ t: 'place', cells, c: p.c });

    if (!this.resolveLines(true)) {
      if (s.combo > 0 && --s.grace <= 0) { s.combo = 0; this.emit({ t: 'comboEnd' }); }
    }
    if (s.movesLeft !== null) { s.movesLeft--; this.dailyErode(); }
    if (s.tray.every(q => !q)) this.refill();
    this.after();
    return true;
  }

  canUse(k: Skill) {
    const s = this.s;
    if (s.over || s.energy < ENERGY_MAX) return false;
    if (s.stuck) return k === 'break' || (k === 'reverse' && this.free() > 0);
    if (k === 'break') return s.board.some(Boolean);
    if (k === 'jam') return s.mode === 'vs';
    if (k === 'freeze') return s.mode !== 'daily' || s.targets.length > 0;
    return true;
  }

  use(k: Skill, at?: number) {
    const s = this.s;
    if (!this.canUse(k)) return false;
    let hit: number[] = [];
    if (k === 'break') {
      if (at === undefined) return false;
      hit = this.area(at);
      if (!hit.some(i => s.board[i])) return false;
    }
    s.energy = 0; s.st.skills++;
    this.emit({ t: 'skill', k });
    if (k === 'break') this.blast(hit, 'skill', at);
    if (k === 'freeze') { if (s.mode === 'daily') s.erodeT += 4; else s.freezeT += 10; }
    if (k === 'over') s.overT = 12;
    if (k === 'reverse') this.refill(true);
    this.after();
    return true;
  }

  /** 3×3。端を指定しても必ず9マスになるよう中心を寄せる */
  area(at: number) {
    const cx = Math.min(N - 2, Math.max(1, at % N)), cy = Math.min(N - 2, Math.max(1, Math.floor(at / N)));
    const out: number[] = [];
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) out.push(idx(cx + x, cy + y));
    return out;
  }

  // ---------- 時間 ----------
  tick(dt: number) {
    const s = this.s;
    if (s.over) return;
    s.time += dt;
    if (s.overT > 0) s.overT = Math.max(0, s.overT - dt);
    if (s.awakenT > 0) { s.awakenT = Math.max(0, s.awakenT - dt); if (!s.awakenT) this.emit({ t: 'awakenEnd' }); }
    if (s.timeLeft !== null) {
      s.timeLeft = Math.max(0, s.timeLeft - dt);
      if (!s.timeLeft) return this.finish('time');
    }
    this.updateLevel();
    if (s.mode === 'chaos' && s.awakenT <= 0) this.tickChaos(dt);
    if (s.mode === 'daily' || s.mode === 'vs' || s.awakenT > 0) return;
    if (s.freezeT > 0) { s.freezeT = Math.max(0, s.freezeT - dt); return; }
    s.erodeT -= dt;
    if (s.erodeT <= WARN_TIME && !s.targets.length) this.pickTargets();
    if (s.erodeT <= 0) { this.erodeNow(); this.after(); }
  }

  private updateLevel() {
    const s = this.s;
    const lv = s.mode === 'survival' ? 1 + Math.floor(s.time / 22) : 1 + Math.floor(s.st.lines / 8);
    if (lv > s.level) { s.level = lv; this.emit({ t: 'levelUp', level: lv }); }
  }
  erodeCount() {
    const s = this.s;
    if (s.mode === 'survival') return 1 + (s.level >= 5 ? 1 : 0) + (s.level >= 10 ? 1 : 0);
    return s.mode !== 'daily' && s.mode !== 'vs' && s.level >= 12 ? 2 : 1;
  }
  protected pickTargets(n = this.erodeCount()) {
    const s = this.s, free: number[] = [];
    s.board.forEach((c, i) => { if (!c) free.push(i); });
    const out: number[] = [];
    while (out.length < n && free.length) out.push(free.splice(Math.floor(this.rnd('e') * free.length), 1)[0]);
    s.targets = out;
    if (out.length) this.emit({ t: 'warn', cells: out });
  }
  protected erodeNow() {
    const s = this.s, hit: number[] = [];
    for (const i of s.targets) {
      if (s.board[i]) { s.st.blocked++; this.gain(5); this.emit({ t: 'blocked', i }); }
      else { s.board[i] = { c: 0, k: 'erode' }; hit.push(i); }
    }
    s.targets = [];
    if (hit.length) this.emit({ t: 'erode', cells: hit });
    if (s.mode !== 'daily') {
      const e = ERODE[s.mode];
      s.erodeMax = Math.max(e.min, e.start * Math.pow(e.k, s.level - 1));
      s.erodeT = s.erodeMax;
    }
    if (hit.length) this.resolveLines(false);
  }
  private dailyErode() {
    const s = this.s;
    if (s.awakenT > 0) return;
    if (s.freezeT > 0) return;
    if (--s.erodeT <= 0) { this.erodeNow(); s.erodeT = s.erodeMax = s.erodeMoves; this.pickTargets(); }
  }

  private tickChaos(dt: number) {
    const s = this.s;
    s.chaosT -= dt;
    if (s.chaosT <= CHAOS_WARN && !s.chaosNext) {
      const all: ChaosKind[] = ['curse', 'shift', 'surge', 'quake', 'gift'];
      s.chaosNext = all[Math.floor(this.rnd('x') * all.length)];
      this.emit({ t: 'chaosWarn', k: s.chaosNext });
    }
    if (s.chaosT > 0) return;
    const k = s.chaosNext!;
    s.chaosNext = null;
    s.chaosT = Math.max(9, CHAOS_EVERY - s.level * 0.5);
    this.chaos(k);
    this.after();
  }
  chaos(k: ChaosKind) {
    const s = this.s, r = () => this.rnd('x');
    const free = () => s.board.flatMap((c, i) => (c ? [] : [i]));
    let cells: number[] = [], row: number | undefined;
    if (k === 'curse' || k === 'surge') {
      const n = k === 'surge' ? 3 : 1 + (s.level >= 6 ? 1 : 0);
      for (let a = 0; a < n; a++) {
        const f = free();
        if (f.length <= 6) break;
        const i = f[Math.floor(r() * f.length)];
        s.board[i] = k === 'curse' ? { c: 0, k: 'curse', hp: 2 } : { c: 0, k: 'erode' };
        cells.push(i);
      }
    } else if (k === 'shift') {
      row = Math.floor(r() * N);
      const src = s.board.slice(row * N, row * N + N);
      const d = r() < 0.5 ? 1 : N - 1;
      for (let x = 0; x < N; x++) { s.board[idx((x + d) % N, row)] = src[x]; cells.push(idx(x, row)); }
    } else if (k === 'quake') {
      // 全ブロックが1段だけ落ちる
      for (let y = N - 2; y >= 0; y--) for (let x = 0; x < N; x++) {
        const a = idx(x, y), b = idx(x, y + 1);
        if (s.board[a] && !s.board[b]) { s.board[b] = s.board[a]; s.board[a] = null; cells.push(b); }
      }
    } else {
      const f = s.board.flatMap((c, i) => (c && c.k === 'n' ? [i] : []));
      for (let a = 0; a < 2 && f.length; a++) {
        const i = f.splice(Math.floor(r() * f.length), 1)[0];
        s.board[i]!.k = r() < 0.5 ? 'bomb' : 'bolt';
        cells.push(i);
      }
    }
    this.emit({ t: 'chaos', k, cells, row });
    this.resolveLines(false);
  }

  // ---------- 消去 ----------
  protected gain(n: number) {
    const s = this.s, before = s.energy;
    s.energy = Math.min(ENERGY_MAX, s.energy + n);
    if (before < ENERGY_MAX && s.energy >= ENERGY_MAX) this.emit({ t: 'energyFull' });
  }

  protected resolveLines(byPlayer: boolean) {
    const s = this.s;
    const { rows, cols } = this.fullLines(i => !!s.board[i]);
    const n = rows.length + cols.length;
    if (!n) return false;
    if (byPlayer) {
      s.combo++; s.grace = GRACE;
      s.st.maxCombo = Math.max(s.st.maxCombo, s.combo);
      s.st.maxMulti = Math.max(s.st.maxMulti, n);
    }
    s.st.lines += n;
    const line = new Set<number>();
    rows.forEach(y => { for (let x = 0; x < N; x++) line.add(idx(x, y)); });
    cols.forEach(x => { for (let y = 0; y < N; y++) line.add(idx(x, y)); });
    const gone = this.destroy([...line], line, true);
    const extra = gone.filter(g => !line.has(g.i)).length;
    const erode = gone.filter(g => g.cell.k === 'erode').length;
    const score = Math.round((50 * n * (n + 1) + extra * 10 + erode * 20) * (byPlayer ? this.comboMult() : 1) * this.mult());
    s.score += score;
    this.emit({ t: 'clear', gone, rows, cols, n, score, combo: byPlayer ? s.combo : 0, cause: byPlayer ? 'line' : 'auto' });
    if (byPlayer) {
      this.onAttack(n, gone[gone.length >> 1]?.i ?? 27);
      if (s.awakenT > 0) s.awakenT = Math.min(15, s.awakenT + 2);
      else if (s.combo % AWAKEN_COMBO === 0) { s.awakenT = 15; s.targets = s.mode === 'daily' ? s.targets : []; s.st.awakens++; this.emit({ t: 'awaken' }); }
    }
    this.checkCleared();
    return true;
  }

  /** 対戦で使う差し込み口 */
  protected onAttack(_lines: number, _at: number) {}

  private blast(cells: number[], cause: 'skill' | 'rescue', at?: number) {
    const gone = this.destroy(cells, new Set(), false);
    const score = gone.length * 15 * this.mult();
    this.s.score += score;
    this.emit({ t: 'clear', gone, rows: [], cols: [], n: 0, score, combo: 0, cause, at });
    this.checkCleared();
  }

  private checkCleared() {
    const s = this.s;
    if (this.free() === N * N) { s.st.allClear++; s.score += 1000 * this.mult(); this.emit({ t: 'allClear' }); }
  }

  /** 特殊ブロックの連鎖を幅優先でたどる。呪いは列消し1回目ではひびが入るだけ */
  private destroy(start: number[], viaLine: Set<number>, energy: boolean): Gone[] {
    const s = this.s, seen = new Set<number>(), gone: Gone[] = [];
    const q = start.map((i, k) => ({ i, d: viaLine.size ? (k % N) * 0.025 : 0, line: viaLine.has(i) }));
    for (let h = 0; h < q.length; h++) {
      const { i, d, line } = q[h], cell = s.board[i];
      if (seen.has(i)) continue;
      seen.add(i);
      if (!cell) continue;
      if (cell.k === 'curse' && line && (cell.hp ?? 1) > 1) { cell.hp = 1; this.emit({ t: 'crack', i }); continue; }
      s.board[i] = null;
      gone.push({ i, cell, delay: d });
      s.st.cells++;
      if (cell.k === 'erode') s.st.erode++;
      if (energy) this.gain((s.mode === 'time' ? 5 : s.mode === 'vs' ? 2 : 3) + (cell.k === 'erode' ? 1 : 0));
      if (cell.k === 'n' || cell.k === 'erode' || cell.k === 'curse') continue;
      s.st.specials++;
      this.emit({ t: 'special', k: cell.k, i, delay: d });
      const x = i % N, y = Math.floor(i / N), nd = d + 0.09;
      if (cell.k === 'bomb') {
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++)
          if (x + a >= 0 && x + a < N && y + b >= 0 && y + b < N) q.push({ i: idx(x + a, y + b), d: nd, line: false });
      } else if (cell.k === 'bolt') {
        for (let a = 0; a < N; a++) q.push({ i: idx(a, y), d: nd + Math.abs(a - x) * 0.02, line: false }, { i: idx(x, a), d: nd + Math.abs(a - y) * 0.02, line: false });
      } else if (cell.k === 'ice') {
        if (s.mode === 'daily') s.erodeT += 2; else s.freezeT += 6;
      } else if (cell.k === 'rainbow') this.gain(40);
    }
    return gone;
  }

  // ---------- 手持ち ----------
  private drawShape(): Shape {
    const s = this.s;
    const hard = Math.min(1.6, 0.6 + s.level * 0.06);
    const w = SHAPES.map(h => h.w * (h.hard === 0 ? 1 : h.hard === 1 ? hard : hard * 0.8));
    let r = this.rnd('p') * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) if ((r -= w[i]) <= 0) return SHAPES[i];
    return SHAPES[0];
  }
  private toPiece(sh: Shape): Piece {
    const s = this.s;
    let cells = sh.cells;
    for (let k = Math.floor(this.rnd('p') * 4); k > 0; k--) cells = rotatePiece({ cells } as Piece).cells;
    const special = this.rnd('p'), which = this.rnd('p'), at = this.rnd('p'), c = Math.floor(this.rnd('p') * COLORS);
    const kinds: Kind[] = s.mode === 'survival' ? ['bomb', 'bolt', 'ice', 'ice', 'rainbow'] : ['bomb', 'bomb', 'bolt', 'bolt', 'ice', 'rainbow'];
    const sp = special < SPECIAL_RATE[s.mode] ? { i: Math.floor(at * cells.length), k: kinds[Math.floor(which * kinds.length)] } : null;
    return { id: s.nextId++, cells, c, sp };
  }
  /** いま1列でも消せる形か */
  private canClear(cells: Cells) {
    for (const r of rotations(cells)) {
      const z = size(r);
      for (let y = 0; y <= N - z.h; y++) for (let x = 0; x <= N - z.w; x++) {
        if (!this.fits(r, x, y)) continue;
        const p = this.preview(r, x, y);
        if (p.rows.length + p.cols.length) return true;
      }
    }
    return false;
  }
  /** 新しい3個を配る。最低1個は必ず置ける（日替わりの通常配布だけは並びを固定） */
  protected refill(force = false) {
    const s = this.s;
    const shapes = [this.drawShape(), this.drawShape(), this.drawShape()];
    if (s.mode !== 'daily' || force) {
      // 置ける見込みのある配布にするための、控えめな手助け
      if (this.rnd('p') < (s.mode === 'chaos' ? 0.2 : 0.32) && !shapes.some(h => this.canClear(h.cells))) {
        const c = SHAPES.filter(h => h.cells.length > 1 && this.canClear(h.cells));
        if (c.length) shapes[Math.floor(this.rnd('p') * 3)] = c[Math.floor(this.rnd('p') * c.length)];
      }
      if (!shapes.some(h => this.canFit(h.cells))) {
        const c = SHAPES.filter(h => this.canFit(h.cells));
        if (c.length) shapes[Math.floor(this.rnd('p') * 3)] = c[Math.floor(this.rnd('p') * c.length)];
      }
    }
    s.tray = shapes.map(h => this.toPiece(h));
    this.emit({ t: 'refill' });
  }

  // ---------- 終了判定 ----------
  private goalValue() {
    const s = this.s;
    if (!s.goal) return 0;
    return s.goal.type === 'score' ? s.score : s.goal.type === 'lines' ? s.st.lines : s.goal.type === 'erode' ? s.st.erode : s.st.cells;
  }
  goalProgress() { return this.s.goal ? Math.min(this.s.goal.target, this.goalValue()) : 0; }

  protected after() {
    const s = this.s;
    if (s.over) return;
    const free = this.free();
    if (!s.inDanger && free <= DANGER_FREE) s.inDanger = true;
    else if (s.inDanger && free >= DANGER_FREE + 8) { this.limitBreak(); s.stuck = false; }
    if (s.goal && this.goalValue() >= s.goal.target) return this.finish('win');
    if (s.movesLeft === 0) return this.finish('moves');
    if (this.anyMove()) { if (s.stuck) this.limitBreak(); s.stuck = false; return; } // 詰みからの脱出

    // 置けない。必殺技が満タンなら、まだ終わりではない
    if (s.energy >= ENERGY_MAX) { if (!s.stuck) { s.stuck = true; this.emit({ t: 'stuck' }); } return; }
    if (this.rescueReady()) return this.rescue();
    s.stuck = true;
    this.finish('stuck');
  }

  private limitBreak() {
    const s = this.s;
    s.inDanger = false; s.st.limitBreaks++; s.score += 500 * this.mult();
    this.emit({ t: 'limitBreak' });
  }

  /** LAST CHANCE：侵食と呪いをすべて消し、最も混んだ4×4を吹き飛ばして配り直す */
  private rescue() {
    const s = this.s;
    s.lastChanceUsed = true; s.st.lastChances++; s.stuck = false;
    this.emit({ t: 'lastChance' });
    let best = -1, bx = 0, by = 0;
    for (let y = 0; y <= N - 4; y++) for (let x = 0; x <= N - 4; x++) {
      let n = 0;
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) if (s.board[idx(x + a, y + b)]) n++;
      if (n > best) { best = n; bx = x; by = y; }
    }
    const hit: number[] = [];
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) hit.push(idx(bx + a, by + b));
    s.board.forEach((c, i) => { if (c && (c.k === 'erode' || c.k === 'curse')) hit.push(i); });
    this.blast(hit, 'rescue');
    this.refill(true);
    this.after();
  }

  protected finish(reason: OverReason) {
    this.s.over = reason;
    this.emit({ t: 'over', reason });
  }
}

export const freshCell = (c = 0, k: Kind = 'n'): Cell => ({ c, k });
