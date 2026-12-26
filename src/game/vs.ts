import { createState, Engine, idx, N } from './engine';
import type { Skill, State } from './types';

export const LAND_SEC = 4;
export const JAM_SEC = 2;
export const STUCK_SEC = 6;
/** 1回に落ちるおじゃまの上限。残りは次の波へ回る */
export const WAVE = 6, WAVE_MAX = 10;
/** ここから自然におじゃまが湧き始め、だんだん速くなるので、必ず決着がつく */
export const RISE_FROM = 30;
const riseGap = (t: number) => Math.max(0.45, 5.5 - (t - RISE_FROM) * 0.075);

/** 同時消しの列数・コンボ・覚醒から、送るおじゃまの数を決める */
export function attackOf(lines: number, combo: number, awake: boolean, over: boolean) {
  const base = [0, combo >= 2 ? 1 : 0, 3, 5, 8, 12][Math.min(5, lines)];
  return (base + Math.min(4, Math.floor(combo / 3)) + (awake ? 1 : 0)) * (over ? 2 : 1);
}
/** JAMで置く2×2。端では内側へ寄せる */
export function jamArea(at: number) {
  const x = Math.min(N - 2, at % N), y = Math.min(N - 2, Math.floor(at / N));
  return [idx(x, y), idx(x + 1, y), idx(x, y + 1), idx(x + 1, y + 1)];
}

export class VsEngine extends Engine {
  static start(seed: number) {
    const s: State = createState('vs', seed);
    s.vs = { pend: 0, sent: 0, riseT: RISE_FROM, stuckT: 0, jams: [] };
    return new VsEngine(s);
  }
  private get v() { return this.s.vs!; }

  /** 相手から届いた攻撃 */
  receive(n: number) {
    if (this.s.over || n <= 0) return;
    this.v.pend = Math.min(60, this.v.pend + n);
    this.emit({ t: 'incoming', n });
    this.aimWave();
  }
  receiveJam(at: number) {
    if (this.s.over) return;
    const cells = jamArea(at); this.v.jams.push({ cells, t: JAM_SEC });
    this.emit({ t: 'jamWarn', cells });
  }
  private aimWave() {
    const s = this.s;
    if (s.targets.length || !this.v.pend) return;
    this.pickTargets(Math.min(WAVE_MAX, WAVE + Math.floor(s.time / 40), this.v.pend));
    s.erodeT = s.erodeMax = LAND_SEC;
  }

  protected onAttack(lines: number, at: number) {
    const s = this.s, clean = this.free() === N * N ? 8 : 0;
    const total = attackOf(lines, s.combo, s.awakenT > 0, s.overT > 0) + clean;
    if (!total) return;
    const cancel = Math.min(total, this.v.pend), sent = total - cancel;
    this.v.pend -= cancel; this.v.sent += sent;
    if (s.targets.length > this.v.pend) s.targets.length = this.v.pend;
    if (!s.targets.length) s.erodeT = s.erodeMax = LAND_SEC;
    this.emit({ t: 'attack', sent, cancel, at });
  }

  use(k: Skill, at?: number) {
    if (k === 'jam' && at === undefined) return false;
    return super.use(k, at);
  }

  tick(dt: number) {
    super.tick(dt);
    const s = this.s, v = this.v;
    if (s.over) return;
    if (s.stuck) { v.stuckT += dt; if (v.stuckT >= STUCK_SEC) { this.finish('stuck'); return; } } else v.stuckT = 0;
    for (const j of v.jams) j.t -= dt;
    const due = v.jams.filter(j => j.t <= 0);
    if (due.length) {
      v.jams = v.jams.filter(j => j.t > 0);
      for (const j of due) {
        // 4マスのうち左上だけが、2回消さないと壊れない呪いになる
        const hit = j.cells.filter((i, k) => { if (s.board[i]) return false; s.board[i] = k ? { c: 0, k: 'erode' } : { c: 0, k: 'curse', hp: 2 }; return true; });
        s.targets = s.targets.filter(i => !hit.includes(i));
        this.emit({ t: 'jam', cells: hit });
      }
      this.resolveLines(false); this.after();
      if (s.over) return;
    }
    if ((v.riseT -= dt) <= 0) { v.riseT = riseGap(s.time); v.pend += 1 + Math.floor(s.time / 70); }
    if (s.awakenT > 0) return; // 覚醒中は降ってこない
    this.aimWave();
    if (s.freezeT > 0) { s.freezeT = Math.max(0, s.freezeT - dt); return; }
    if (!v.pend || !s.targets.length) return;
    if ((s.erodeT -= dt) <= 0) {
      v.pend = Math.max(0, v.pend - s.targets.length);
      this.erodeNow(); s.erodeT = s.erodeMax = LAND_SEC;
      this.after(); this.aimWave();
    }
  }
  /** 相手が切断したときなど、外から終わらせる */
  concede() { if (!this.s.over) this.finish('stuck'); }
}
