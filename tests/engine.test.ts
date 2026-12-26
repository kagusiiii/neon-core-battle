import { describe, expect, it } from 'vitest';
import { AWAKEN_COMBO, createState, Engine, idx, N } from '../src/game/engine';
import { dailySpec } from '../src/game/daily';
import { rotate, rotations, SHAPES, size, type Cells } from '../src/game/shapes';
import type { GameEvent, Kind, Mode, Piece, Skill } from '../src/game/types';
import { play } from './play';

const MODES: Mode[] = ['classic', 'survival', 'time', 'chaos', 'daily'];
const DAY = '2026-12-26';
const shape = (id: string): Cells => SHAPES.find(s => s.id === id)!.cells;
const pc = (id: string, sp: Piece['sp'] = null): Piece => ({ id: 900, cells: shape(id), c: 1, sp });
const K: Record<string, Kind> = { '#': 'n', E: 'erode', K: 'curse', B: 'bomb', T: 'bolt', I: 'ice', R: 'rainbow' };
/** 文字の盤面からエンジンを作る。侵食は止めておく */
function make(rows: string[], tray: (Piece | null)[] = [pc('dot'), pc('dot'), pc('dot')], mode: Mode = 'classic') {
  const e = Engine.create(mode, 5, DAY); e.drain();
  e.s.board = Array(64).fill(null); e.s.targets = [];
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (K[c]) e.s.board[idx(x, y)] = { c: 0, k: K[c], ...(c === 'K' ? { hp: 2 } : {}) }; }));
  e.s.tray = tray; return e;
}
const of = <T extends GameEvent['t']>(e: Engine, t: T) => e.drain().filter(v => v.t === t) as Extract<GameEvent, { t: T }>[];
const filled = (e: Engine) => N * N - e.free();
const CHECK = Array.from({ length: 8 }, (_, y) => (y % 2 ? '.#.#.#.#' : '#.#.#.#.'));

describe('形と回転', () => {
  it('4回転で元に戻り、マス数と縦横が正しい', () => {
    for (const s of SHAPES) {
      let c = s.cells; expect(size(rotate(c))).toEqual({ w: size(c).h, h: size(c).w });
      for (let k = 0; k < 4; k++) c = rotate(c);
      expect(c).toEqual(s.cells);
    }
    expect(['o4', 'i3', 't4'].map(i => rotations(shape(i)).length)).toEqual([1, 2, 4]);
  });
});

describe('配置', () => {
  it('盤外・重なりは拒否し、手持ちも得点も変わらない', () => {
    const e = make(['#'], [pc('i3'), null, null]);
    for (const [x, y] of [[6, 0], [-1, 0], [0, 0], [0, 8]]) expect(e.place(0, x, y)).toBe(false);
    expect(e.s.tray[0]).not.toBeNull(); expect(e.s.score).toBe(0); expect(filled(e)).toBe(1);
  });
  it('3個使い切ると3個補充', () => { const e = make([]); e.place(0, 0, 0); e.place(1, 2, 2); expect(e.s.tray.filter(Boolean).length).toBe(1); e.place(2, 4, 4); expect(e.s.tray.filter(Boolean).length).toBe(3); });
  it('補充された手持ちは必ず1個以上置ける', () => {
    for (let n = 0; n < 150; n++) { const e = make(CHECK.map((r, y) => [...r].map((c, x) => (c === '#' || (x * 7 + y * 3 + n) % 4 === 0 ? '#' : '.')).join('')), [pc('dot'), null, null]); const f = e.s.board.findIndex(c => !c); if (f < 0) continue; e.place(0, f % 8, f >> 3); if (e.s.tray.every(Boolean)) expect(e.anyMove()).toBe(true); }
  });
});

describe('消去・得点・コンボ', () => {
  it('横1列', () => { const e = make(['#######.', '#']); e.place(0, 7, 0); expect(filled(e)).toBe(1); expect(e.s.score).toBe(1 + 100); expect(e.s.st.lines).toBe(1); });
  it('縦1列', () => { const e = make([...Array(7).fill('..#'), '#']); e.place(0, 2, 7); expect(filled(e)).toBe(1); });
  it('縦横同時は交点を二重に数えず、単発2回より高い', () => {
    const e = make(['.#######', ...Array(7).fill('#')].map((r, y) => (y === 3 ? '#..#' : r))); e.place(0, 0, 0);
    const [c] = of(e, 'clear'); expect(c.n).toBe(2); expect(c.gone.length).toBe(15); expect(c.score).toBe(300); expect(filled(e)).toBe(1);
  });
  it('コンボ倍率と、3手消せないと途切れること', () => {
    const e = make(['', '', '', '#']); const clear = () => { for (let x = 0; x < 7; x++) e.s.board[x] = { c: 0, k: 'n' }; e.s.tray = [pc('dot'), pc('dot'), pc('dot')]; e.drain(); e.place(0, 7, 0); return of(e, 'clear')[0].score; };
    expect([clear(), clear(), clear()]).toEqual([100, 150, 200]); expect(e.s.combo).toBe(3);
    e.s.tray = [pc('dot'), pc('dot'), pc('dot')]; e.place(0, 1, 5); e.place(1, 3, 5); expect(e.s.combo).toBe(3); e.place(2, 5, 5); expect(e.s.combo).toBe(0);
  });
  it('覚醒×2とOVERDRIVE×3は重なる', () => { const e = make(['#######.', '#']); e.s.awakenT = 5; e.s.overT = 5; e.place(0, 7, 0); expect(e.s.score).toBe(6 + 600); });
  it('全消しボーナス', () => { const e = make(['#######.']); e.place(0, 7, 0); expect(e.s.st.allClear).toBe(1); expect(e.s.score).toBe(1101); });
  it('ドラッグ中の予告と実際に消える列が一致', () => { const e = make(['#####...', '#']); const p = e.preview(shape('i3'), 5, 0); expect(p).toEqual({ rows: [0], cols: [] }); });
});

describe('侵食', () => {
  it('予告してから発生し、列で壊せる', () => {
    const e = make([], undefined, 'survival'); e.tick(4.5); const [i] = e.s.targets; expect(i).toBeDefined(); e.tick(2.6); expect(e.s.board[i]?.k).toBe('erode');
    const f = make(['EEEEEEE.', '#']); f.place(0, 7, 0); expect(f.s.st.erode).toBe(7); expect(f.s.score).toBe(1 + 240);
  });
  it('予告マスを埋めると防げる', () => { const e = make([], undefined, 'survival'); e.tick(4.5); const i = e.s.targets[0]; e.place(0, i % 8, i >> 3); e.tick(3); expect(e.s.st.blocked).toBe(1); expect(e.s.board.some(c => c?.k === 'erode')).toBe(false); });
  it('進むほど速くなる', () => {
    const gaps = (m: Mode, lv: number) => { const e = make([], undefined, m); e.s.level = lv; e.s.erodeT = 0.01; e.tick(0.02); return e.s.erodeMax; };
    for (const m of ['classic', 'survival', 'time', 'chaos'] as Mode[]) { expect(gaps(m, 6)).toBeLessThan(gaps(m, 1)); expect(gaps(m, 60)).toBeGreaterThan(2); }
  });
  it('FREEZEは10秒、覚醒中も停止', () => {
    const e = make(['#'], undefined, 'survival'); e.s.energy = 100; e.use('freeze'); const t = e.s.erodeT; for (let k = 0; k < 99; k++) e.tick(0.1); expect(e.s.erodeT).toBe(t); for (let k = 0; k < 5; k++) e.tick(0.1); expect(e.s.erodeT).toBeLessThan(t);
    const f = make([], undefined, 'survival'); f.s.awakenT = 9; const u = f.s.erodeT; f.tick(5); expect(f.s.erodeT).toBe(u);
  });
});

describe('特殊ブロック', () => {
  const fire = (c: string) => { const e = make(['....#', '', '', '...###', `####${c}##.`, '', '', '#']); e.place(0, 7, 4); return e; };
  const has = (e: Engine, x: number, y: number) => !!e.s.board[idx(x, y)];
  it('爆弾は3×3', () => { const e = fire('B'); expect([3, 4, 5].some(x => has(e, x, 3))).toBe(false); expect(has(e, 4, 0)).toBe(true); });
  it('雷は縦横', () => { const e = fire('T'); expect(has(e, 4, 0)).toBe(false); expect(has(e, 3, 3)).toBe(true); });
  it('氷結は侵食停止、虹は大量エネルギー', () => { expect(fire('I').s.freezeT).toBe(6); expect(fire('R').s.energy).toBe(fire('#').s.energy + 40); });
  it('呪いは列なら2回、爆発なら1回', () => {
    const e = make(['##K####.', '', '', '#']); e.place(0, 7, 0); expect(e.s.board[2]).toMatchObject({ k: 'curse', hp: 1 });
    for (const x of [0, 1, 3, 4, 5, 6]) e.s.board[x] = { c: 0, k: 'n' }; e.place(1, 7, 0); expect(e.s.board[2]).toBeNull();
    const f = make(['', '..K', '', '', '#']); f.s.energy = 100; f.use('break', idx(2, 1)); expect(f.s.board[idx(2, 1)]).toBeNull();
  });
  it('連鎖する／回転しても特殊マスがずれない', () => {
    const e = make(['....B', '', '', '', '####T##.', '', '', '#']); e.s.board[idx(5, 1)] = { c: 0, k: 'n' }; e.place(0, 7, 4); expect(e.s.board[idx(5, 1)]).toBeNull();
    const f = make([], [pc('i3', { i: 2, k: 'bomb' }), null, null]); f.rotate(0); f.place(0, 0, 0); expect(f.s.board[idx(0, 2)]?.k).toBe('bomb');
  });
});

describe('必殺技', () => {
  it('満タンでのみ使え、使うと空になる', () => { for (const k of ['break', 'freeze', 'reverse', 'over'] as Skill[]) { const e = make(['##']); e.s.energy = 99; expect(e.use(k, 0)).toBe(false); e.s.energy = 100; expect(e.use(k, 0)).toBe(true); expect(e.s.energy).toBe(0); } });
  it('BREAKは3×3', () => { const e = make(Array(5).fill('#####')); e.s.energy = 100; e.use('break', idx(2, 2)); expect(filled(e)).toBe(16); });
  it('REVERSEは手持ちを全交換', () => { const e = make(['#']), ids = e.s.tray.map(p => p!.id); e.s.energy = 100; e.use('reverse'); expect(e.s.tray.every(p => p && !ids.includes(p.id))).toBe(true); });
  it('OVERDRIVEは時間で切れる', () => { const e = make(['#']); e.s.energy = 100; e.use('over'); expect(e.mult()).toBe(3); e.tick(12.1); expect(e.mult()).toBe(1); });
});

describe('覚醒・救済・終了', () => {
  it('連続コンボで覚醒し、時間で終わる', () => {
    const e = make(['', '', '', '#']); for (let n = 0; n < AWAKEN_COMBO; n++) { for (let x = 0; x < 7; x++) e.s.board[x] = { c: 0, k: 'n' }; e.s.tray = [pc('dot'), pc('dot'), pc('dot')]; e.place(0, 7, 0); }
    expect(of(e, 'awaken').length).toBe(1); expect(e.s.awakenT).toBe(15); e.tick(15.1); expect(of(e, 'awakenEnd').length).toBe(1);
  });
  const stuck = (o: Partial<Engine['s']>, st: Partial<Engine['s']['st']> = {}) => { const e = make(CHECK, [pc('dot'), pc('o9'), null]); Object.assign(e.s, o); Object.assign(e.s.st, st); e.place(0, 1, 0); return e; };
  it('どの向きでも置けないと終了。回せば入るなら続行', () => {
    expect(stuck({}).s.over).toBe('stuck');
    const e = make(['###.####', '###.####', '###.####', '###.####', '#.###.##', '##.##.#.', '.####.##', '###.###.'], [pc('dot'), pc('i4'), null]);
    e.place(0, 1, 4); expect(e.s.over).toBeNull();
  });
  it('条件を満たすと一度だけLAST CHANCE', () => {
    const e = stuck({}, { lines: 15 }); expect(e.s.over).toBeNull(); expect(e.s.st.lastChances).toBe(1); expect(e.anyMove()).toBe(true); expect(e.rescueReady()).toBe(false);
    expect(stuck({ lastChanceUsed: true }, { lines: 99 }).s.over).toBe('stuck'); expect(stuck({}, { lines: 14 }).s.over).toBe('stuck');
  });
  it('満タンなら必殺技で脱出する猶予がある', () => { for (const k of ['break', 'reverse'] as Skill[]) { const e = stuck({ energy: 100 }); expect(e.s.stuck).toBe(true); expect(e.s.over).toBeNull(); expect(e.canUse('freeze')).toBe(false); e.use(k, 27); expect(e.s.over).toBeNull(); expect(e.s.stuck).toBe(false); expect(e.s.st.limitBreaks).toBe(1); } });
  it('ピンチ脱出でLIMIT BREAK', () => { const e = make(['#######.', '########'.slice(1), '########'.slice(1), '########'.slice(1), '########'.slice(1), '########'.slice(1), '####']); e.s.inDanger = true; for (let y = 1; y < 6; y++) { e.s.board[idx(7, y)] = null; } e.s.board[idx(3, 0)] = { c: 0, k: 'bolt' }; e.s.board[idx(3, 3)] = { c: 0, k: 'bomb' }; e.place(0, 7, 0); expect(e.free()).toBeGreaterThanOrEqual(34); expect(of(e, 'limitBreak').length).toBe(1); });
  it('TIME ATTACKは120秒', () => { const e = make([], undefined, 'time'); let t = 0; while (!e.s.over && t < 200) { e.tick(0.1); t += 0.1; if (filled(e) > 20) e.s.board.fill(null); } expect(e.s.over).toBe('time'); expect(t).toBeCloseTo(120, 0); });
});

describe('CHAOS・DAILY・保存', () => {
  it('障害は盤面の数を壊さない', () => {
    for (const k of ['shift', 'quake', 'gift'] as const) { const e = make(['#.#', '', '.##', '', '...#']); e.chaos(k); expect(filled(e)).toBe(5); }
    const e = make([]); e.chaos('surge'); expect(e.s.board.filter(c => c?.k === 'erode').length).toBe(3); e.chaos('curse'); expect(e.s.board.some(c => c?.k === 'curse')).toBe(true);
  });
  it('同じ日付は同じ問題・同じ手順なら同じ結果', () => {
    const a = play(Engine.create('daily', 1, DAY), 1), b = play(Engine.create('daily', 999, DAY), 1); expect(a.s.score).toBe(b.s.score); expect(a.s.tray).toEqual(b.s.tray); expect(dailySpec('2026-12-27').seed).not.toBe(dailySpec(DAY).seed);
  });
  it('1年分の問題で最初から揃った列がない', () => { for (let d = 0; d < 365; d++) { const e = new Engine(createState('daily', 1, new Date(Date.UTC(2027, 0, 1 + d)).toISOString().slice(0, 10))); expect(e.preview([], 0, 0)).toEqual({ rows: [], cols: [] }); } });
  it('中断セーブから寸分たがわず再開', () => { for (const m of MODES) { const a = play(Engine.create(m, 3, DAY), 1, 8), b = new Engine(JSON.parse(JSON.stringify(a.s))); play(a, 1, 60); play(b, 1, 60); expect(b.s).toEqual(a.s); } });
});

describe('自動プレイ', () => {
  it.each(MODES)('%s を最後まで遊んで矛盾が出ない', m => {
    for (let k = 0; k < 5; k++) {
      const e = play(Engine.create(m, 50 + k, `2027-02-0${k + 1}`), 3, 500), s = e.s;
      expect(Number.isInteger(s.score)).toBe(true); expect(s.energy).toBeLessThanOrEqual(100); expect(e.preview([], 0, 0)).toEqual({ rows: [], cols: [] });
      if (s.over === 'stuck') expect(e.anyMove()).toBe(false);
    }
  });
});
