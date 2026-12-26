import { hash, makeRng } from './rng';
import type { Cell, Goal } from './types';

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export interface DailySpec { key: string; seed: number; goal: Goal; moves: number; board: (Cell | null)[]; erodeEvery: number }

/** 日付だけから、全員共通の盤面・目標・手数を作る */
export function dailySpec(key: string): DailySpec {
  const seed = hash('neon-core:' + key);
  const r = makeRng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const goal = pick<Goal>([
    { type: 'lines', target: 12 + Math.floor(r() * 4) },
    { type: 'score', target: 3000 + Math.floor(r() * 5) * 250 },
    { type: 'erode', target: 7 + Math.floor(r() * 3) },
    { type: 'cells', target: 90 + Math.floor(r() * 4) * 8 },
  ]);
  const board: (Cell | null)[] = Array(64).fill(null);
  const sym = pick([
    (x: number, y: number) => [[x, y], [7 - x, y]],
    (x: number, y: number) => [[x, y], [7 - x, 7 - y]],
    (x: number, y: number) => [[x, y], [y, x]],
  ]);
  const n = 7 + Math.floor(r() * 3);
  const c = Math.floor(r() * 6);
  for (let k = 0; k < n; k++) {
    const x = Math.floor(r() * 8), y = Math.floor(r() * 8);
    const cell: Cell = k < 3 ? { c: 0, k: 'erode' } : { c: (c + (k % 2)) % 6, k: 'n' };
    for (const [a, b] of sym(x, y)) board[b * 8 + a] = { ...cell };
  }
  // 最初から揃っている列は崩しておく
  for (let a = 0; a < 8; a++) {
    if ([0, 1, 2, 3, 4, 5, 6, 7].every(b => board[a * 8 + b])) board[a * 8 + 3] = null;
    if ([0, 1, 2, 3, 4, 5, 6, 7].every(b => board[b * 8 + a])) board[24 + a] = null;
  }
  return { key, seed, goal, moves: 34, board, erodeEvery: 3 + Math.floor(r() * 2) };
}
