/** 自分について相手に見せる「最新の状態」。毎回これを丸ごと送る。差分は送らない */
export interface Pub { [k: string]: unknown }
export interface Peer { id: string; me: boolean; data: Pub }
/** 同じ合言葉に入っている人どうしの部屋 */
export interface Channel {
  readonly me: string;
  set(patch: Pub): void;
  peers(): Peer[];
  leave(): void;
}
export interface Net {
  readonly kind: 'claude' | 'ws';
  join(name: string): Promise<Channel>;
}

// ---- 対戦中にやりとりする中身 ---------------------------------------------
/** 盤面1マスを1文字で表す: 0-5 色 / e 侵食 / k,q 呪い / 特殊は種類ごとに文字を分ける */
import type { Cell, Kind } from '../game/types';
const SP: Kind[] = ['bomb', 'bolt', 'ice', 'rainbow'];
export const encode = (b: (Cell | null)[]) => b.map(c => !c ? '.' : c.k === 'n' ? String(c.c) : c.k === 'erode' ? 'e' : c.k === 'curse' ? (c.hp === 1 ? 'q' : 'k') : String.fromCharCode(65 + SP.indexOf(c.k) * 6 + c.c)).join('');
export function decode(s: unknown): (Cell | null)[] {
  if (typeof s !== 'string' || s.length !== 64) return Array(64).fill(null);
  return [...s].map((ch): Cell | null => {
    if (ch >= '0' && ch <= '5') return { c: +ch, k: 'n' };
    if (ch === 'e') return { c: 0, k: 'erode' };
    if (ch === 'k' || ch === 'q') return { c: 0, k: 'curse', hp: ch === 'k' ? 2 : 1 };
    const n = ch.charCodeAt(0) - 65; return n >= 0 && n < 24 ? { c: n % 6, k: SP[Math.floor(n / 6)] } : null;
  });
}
const num = (v: unknown, a: number, b: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(a, Math.min(b, Math.floor(v))) : a);

/** 相手から見える状態。受け取った値は信用せず、必ずここで検査する */
export interface Snap {
  name: string; vs: string; rd: number; ready: boolean; ph: 'wait' | 'play' | 'end';
  board: (Cell | null)[]; sent: number; jams: [number, number][]; pend: number; energy: number; combo: number; awake: boolean; danger: number; ko: number; win: number; hb: number;
}
export function read(d: Pub): Snap {
  const jams = Array.isArray(d.jm) ? d.jm.slice(-4).filter((j): j is [number, number] => Array.isArray(j) && j.length === 2).map(([a, b]): [number, number] => [num(a, 0, 1e6), num(b, 0, 63)]) : [];
  return {
    name: cleanName(d.nm) || 'PLAYER', vs: typeof d.vs === 'string' ? d.vs.slice(0, 64) : '', rd: num(d.rd, 0, 1e6), ready: d.ok === true, ph: d.ph === 'play' || d.ph === 'end' ? d.ph : 'wait',
    board: decode(d.b), sent: num(d.at, 0, 1e6), jams, pend: num(d.pe, 0, 99), energy: num(d.en, 0, 100), combo: num(d.co, 0, 999), awake: d.aw === true, danger: num(d.dg, 0, 100), ko: num(d.ko, 0, 1e6), win: num(d.wn, 0, 1e6), hb: num(d.hb, 0, 1e9),
  };
}
export const cleanName = (v: unknown) => (typeof v === 'string' ? [...v.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim()].slice(0, 10).join('') : '');
