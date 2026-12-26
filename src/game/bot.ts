import { Engine, idx, N } from './engine';
import { rotations } from './shapes';

/** 1手先を読むCPU。sloppyが大きいほど、良くない手も選ぶ */
export function botMove(e: Engine, sloppy = 0): boolean {
  let best = -1e9, at = [-1, 0, 0, 0];
  e.s.tray.forEach((p, slot) => p && rotations(p.cells).forEach((cells, k) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!e.fits(cells, x, y)) continue;
      const add = new Set(cells.map(([a, b]) => idx(x + a, y + b))), l = e.preview(cells, x, y);
      const on = (a: number, b: number) => a < 0 || b < 0 || a >= N || b >= N || (!l.rows.includes(b) && !l.cols.includes(a) && (!!e.s.board[idx(a, b)] || add.has(idx(a, b))));
      let v = (l.rows.length + l.cols.length) * 14 + cells.length * 0.5 + Math.random() * sloppy;
      for (const t of e.s.targets) if (add.has(t)) v += 3;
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
export const densest = (e: Engine) => {
  let n = -1, at = 9;
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const c = e.area(idx(x, y)).filter(i => e.s.board[i]).length; if (c > n) { n = c; at = idx(x, y); } }
  return at;
};
/** 相手の盤面で、いちばん空いている2×2 */
export function openest(b: (unknown | null)[]) {
  let n = -1, at = 27;
  for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) {
    let c = 0; for (let v = -1; v < 3; v++) for (let u = -1; u < 3; u++) if (x + u >= 0 && x + u < N && y + v >= 0 && y + v < N && !b[idx(x + u, y + v)]) c++;
    if (c > n) { n = c; at = idx(x, y); }
  }
  return at;
}
/** 使えるなら必殺技を使う。JAMを選んだときは相手盤面の位置を返す */
export function botSkill(e: Engine, foe: (unknown | null)[]): number | null {
  if (e.s.energy < 100) return null;
  if (e.s.stuck || e.danger() > 0.5) { if (!e.use('break', densest(e))) e.use('reverse'); return null; }
  if (Math.random() < 0.6) { const at = openest(foe); return e.use('jam', at) ? at : null; }
  e.use('over'); return null;
}
