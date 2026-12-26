import { Engine, idx, N } from '../src/game/engine';
import { rotations } from '../src/game/shapes';

/** 1手先だけを見る素朴なプレイヤー。バランス確認用 */
export function move(e: Engine): boolean {
  let best = -1e9, at = [-1, 0, 0, 0];
  e.s.tray.forEach((p, slot) => p && rotations(p.cells).forEach((cells, k) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!e.fits(cells, x, y)) continue;
      const add = new Set(cells.map(([a, b]) => idx(x + a, y + b))), l = e.preview(cells, x, y);
      const on = (a: number, b: number) => a < 0 || b < 0 || a >= N || b >= N || (!l.rows.includes(b) && !l.cols.includes(a) && (!!e.s.board[idx(a, b)] || add.has(idx(a, b))));
      let v = (l.rows.length + l.cols.length) * 14 + cells.length * 0.5;
      for (const y2 of l.rows) for (let a = 0; a < N; a++) if (e.s.board[idx(a, y2)]?.k === 'erode') v += 4;
      for (const x2 of l.cols) for (let b = 0; b < N; b++) if (e.s.board[idx(x2, b)]?.k === 'erode') v += 4;
      for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
        const o = on(a, b);
        if (on(a + 1, b) !== o) v--;
        if (on(a, b + 1) !== o) v--;
        if (!o && on(a - 1, b) && on(a + 1, b) && on(a, b - 1) && on(a, b + 1)) v -= 6;
      }
      if (v > best) { best = v; at = [slot, k, x, y]; }
    }
  }));
  if (at[0] < 0) return false;
  const want = JSON.stringify(rotations(e.s.tray[at[0]]!.cells)[at[1]]);
  for (let k = 0; k < 4 && JSON.stringify(e.s.tray[at[0]]!.cells) !== want; k++) e.rotate(at[0]);
  return e.place(at[0], at[2], at[3]);
}
const densest = (e: Engine) => {
  let n = -1, at = 9;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const c = e.area(idx(x, y)).filter(i => e.s.board[i]).length; if (c > n) { n = c; at = idx(x, y); } }
  return at;
};
export function play(e: Engine, sec: number, max = 1500) {
  for (let n = 0; n < max && !e.s.over; n++) {
    if (e.s.stuck || (e.s.energy >= 100 && e.danger() > 0.45)) { if (!e.use('break', densest(e))) e.use('reverse'); } else if (e.s.energy >= 100) e.use('over');
    if (!e.s.over && !e.s.stuck) move(e);
    for (let t = 0; t < sec && !e.s.over; t += 0.1) e.tick(0.1);
    e.drain();
  }
  return e;
}
