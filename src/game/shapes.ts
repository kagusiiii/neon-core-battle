import type { Piece } from './types';

export interface Shape { id: string; cells: [number, number][]; w: number; hard: number }

const parse = (id: string, rows: string[], w: number, hard = 0): Shape => ({
  id, w, hard,
  cells: rows.flatMap((r, y) => [...r].flatMap((ch, x) => (ch === '#' ? [[x, y] as [number, number]] : []))),
});

/** 回転できる前提なので、鏡像は持つが回転違いは持たない */
export const SHAPES: Shape[] = [
  parse('dot', ['#'], 3),
  parse('i2', ['##'], 6),
  parse('i3', ['###'], 9),
  parse('i4', ['####'], 8),
  parse('i5', ['#####'], 5, 1),
  parse('v3', ['#.', '##'], 8),
  parse('o4', ['##', '##'], 9),
  parse('l4', ['#..', '###'], 7),
  parse('j4', ['..#', '###'], 7),
  parse('t4', ['.#.', '###'], 7),
  parse('s4', ['.##', '##.'], 5, 1),
  parse('z4', ['##.', '.##'], 5, 1),
  parse('r6', ['###', '###'], 6, 1),
  parse('v5', ['#..', '#..', '###'], 5, 1),
  parse('d2', ['#.', '.#'], 2, 1),
  parse('u5', ['#.#', '###'], 2, 2),
  parse('x5', ['.#.', '###', '.#.'], 2, 2),
  parse('o9', ['###', '###', '###'], 4, 2),
];

export type Cells = [number, number][];

/** 時計回りに90度。並び順を保つので特殊ブロックの位置も一緒に回る */
export function rotate(cells: Cells): Cells {
  const h = Math.max(...cells.map(c => c[1])) + 1;
  return cells.map(([x, y]) => [h - 1 - y, x]);
}

export function size(cells: Cells) {
  return { w: Math.max(...cells.map(c => c[0])) + 1, h: Math.max(...cells.map(c => c[1])) + 1 };
}

export function rotations(cells: Cells): Cells[] {
  const out: Cells[] = [];
  const seen = new Set<string>();
  let c = cells;
  for (let i = 0; i < 4; i++) {
    const key = c.map(p => p.join()).sort().join('|');
    if (!seen.has(key)) { seen.add(key); out.push(c); }
    c = rotate(c);
  }
  return out;
}

export const rotatePiece = (p: Piece): Piece => ({ ...p, cells: rotate(p.cells) });
