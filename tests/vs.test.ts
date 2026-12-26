import { describe, expect, it } from 'vitest';
import { attackOf, jamArea, LAND_SEC, STUCK_SEC, VsEngine } from '../src/game/vs';
import { botMove, botSkill } from '../src/game/bot';
import type { GameEvent } from '../src/game/types';

const dot = (id: number) => ({ id, cells: [[0, 0]] as [number, number][], c: 1, sp: null });
function make(rows: string[] = []) { const e = VsEngine.start(5); e.s.board = Array(64).fill(null); rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') e.s.board[y * 8 + x] = { c: 0, k: 'n' }; })); e.s.tray = [dot(1), dot(2), dot(3)]; e.drain(); return e; }
const of = (e: VsEngine, t: GameEvent['t']) => e.drain().filter(v => v.t === t);
const junk = (e: VsEngine) => e.s.board.filter(c => c?.k === 'erode').length;

describe('攻撃と相殺', () => {
  it('まとめ消しとコンボほど強い', () => { expect([1, 2, 3, 4, 5].map(n => attackOf(n, 1, false, false))).toEqual([0, 3, 5, 8, 12]); expect(attackOf(1, 6, false, false)).toBe(3); expect(attackOf(2, 1, false, true)).toBe(6); });
  it('2列消しで送る', () => { const e = make(['#######.', '#######.', '', '#']); e.s.tray[0] = { ...dot(1), cells: [[0, 0], [0, 1]] }; e.place(0, 7, 0); expect(e.s.vs!.sent).toBe(3); });
  it('来ている分を先に相殺し、残りだけ送る', () => { const e = make(['#######.', '#######.', '', '#']); e.receive(2); expect(e.s.targets.length).toBe(2); e.s.tray[0] = { ...dot(1), cells: [[0, 0], [0, 1]] }; e.place(0, 7, 0); expect(e.s.vs!.pend).toBe(0); expect(e.s.targets.length).toBe(0); expect(e.s.vs!.sent).toBe(1); e.tick(LAND_SEC + 1); expect(junk(e)).toBe(0); });
});
describe('おじゃま', () => {
  it('予告のあと落ち、多い分は波に分かれる', () => { const e = make(); e.receive(9); expect(e.s.targets.length).toBe(6); e.tick(3); expect(junk(e)).toBe(0); e.tick(1.1); expect(junk(e)).toBe(6); expect(e.s.targets.length).toBe(3); e.tick(4.1); expect(junk(e)).toBe(9); });
  it('予告マスを埋めれば防げる', () => { const e = make(); e.receive(1); const t = e.s.targets[0]; e.place(0, t % 8, t >> 3); e.tick(4.1); expect(junk(e)).toBe(0); expect(e.s.vs!.pend).toBe(0); });
  it('JAMは2秒後に狙った2×2へ。先に埋めた所は防げる', () => { const e = make(); expect(jamArea(63)).toEqual([54, 55, 62, 63]); e.receiveJam(63); e.place(0, 7, 7); e.tick(2.1); expect(e.s.board[54]?.k).toBe('curse'); expect(e.s.board[63]?.k).toBe('n'); expect(junk(e)).toBe(2); });
  it('覚醒中は降らない', () => { const e = make(); e.receive(3); e.s.awakenT = 9; e.tick(5); expect(junk(e)).toBe(0); });
});
it('必殺技待ちの引き延ばしは時間切れになる', () => { const e = make(Array.from({ length: 8 }, (_, y) => (y % 2 ? '.#.#.#.#' : '#.#.#.#.'))); e.s.tray = [dot(1), { ...dot(2), cells: [[0, 0], [1, 0], [2, 0]] }, null]; e.s.energy = 100; e.place(0, 1, 0); expect(e.s.stuck).toBe(true); for (let k = 0; k < STUCK_SEC * 10 + 3; k++) e.tick(0.1); expect(e.s.over).toBe('stuck'); });

function duel(seed: number, secA: number, secB: number) {
  const P = [VsEngine.start(seed), VsEngine.start(seed)], gap = [secA, secB], wait = [secA, secB], seen = [0, 0]; let t = 0;
  while (!P[0].s.over && !P[1].s.over && t < 900) {
    t += 0.1;
    P.forEach((e, i) => {
      const f = P[1 - i]; e.tick(0.1); if ((wait[i] -= 0.1) <= 0) { wait[i] = gap[i] * (0.7 + Math.random() * 0.6); const j = botSkill(e, f.s.board); if (j !== null) f.receiveJam(j); if (!e.s.stuck) botMove(e, 4); }
      if (f.s.vs!.sent > seen[i]) { e.receive(f.s.vs!.sent - seen[i]); seen[i] = f.s.vs!.sent; } e.drain();
    });
  }
  return { t, w: P[0].s.over ? 1 : 0, sent: P.map(e => e.s.vs!.sent), over: P.some(e => e.s.over) };
}
it('CPUどうしは必ず決着し、速いほうが勝ち越す', () => {
  const med = (a: number[]) => a.sort((x, y) => x - y)[a.length >> 1];
  for (const [a, b] of [[2, 2], [1.5, 3], [3.5, 3.5]]) { const r = Array.from({ length: 14 }, (_, k) => duel(k * 77 + 1, a, b)); console.log(a, b, '決着', med(r.map(x => x.t)).toFixed(0), '秒 最短', Math.min(...r.map(x => x.t)).toFixed(0), '最長', Math.max(...r.map(x => x.t)).toFixed(0), '先手勝ち', r.filter(x => x.w === 0).length, '攻撃', med(r.map(x => x.sent[0]))); expect(r.every(x => x.over)).toBe(true); if (a < b) expect(r.filter(x => x.w === 0).length).toBeGreaterThan(8); }
});
