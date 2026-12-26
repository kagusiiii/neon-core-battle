export type Mode = 'classic' | 'survival' | 'time' | 'chaos' | 'daily' | 'vs';
export type Kind = 'n' | 'bomb' | 'bolt' | 'ice' | 'rainbow' | 'erode' | 'curse';
export type Skill = 'break' | 'jam' | 'freeze' | 'reverse' | 'over';
export type ChaosKind = 'curse' | 'shift' | 'surge' | 'quake' | 'gift';
export type OverReason = 'stuck' | 'time' | 'moves' | 'win';

export interface Cell { c: number; k: Kind; hp?: number }
export interface Piece { id: number; cells: [number, number][]; c: number; sp: { i: number; k: Kind } | null }
export type GoalType = 'lines' | 'score' | 'erode' | 'cells';
export interface Goal { type: GoalType; target: number }

export interface RunStats {
  lines: number; placed: number; cells: number; erode: number; blocked: number; maxCombo: number;
  maxMulti: number; skills: number; awakens: number; limitBreaks: number; lastChances: number;
  specials: number; allClear: number;
}

/** JSONにそのまま保存できる、1プレイの全状態 */
export interface State {
  mode: Mode; seed: number; rng: { p: number; e: number; x: number };
  board: (Cell | null)[]; tray: (Piece | null)[]; nextId: number;
  score: number; combo: number; grace: number; energy: number;
  time: number; timeLeft: number | null; movesLeft: number | null; goal: Goal | null; dailyKey: string | null;
  erodeT: number; erodeMax: number; targets: number[]; level: number; erodeMoves: number;
  freezeT: number; overT: number; awakenT: number;
  inDanger: boolean; lastChanceUsed: boolean; stuck: boolean;
  chaosT: number; chaosNext: ChaosKind | null;
  over: OverReason | null; st: RunStats;
  vs: VsState | null;
}
/** 対戦だけで使う状態 */
export interface VsState {
  /** これから落ちてくるおじゃまの数 */
  pend: number;
  /** 相手へ送った累計。差分ではなく累計で伝えるので、通信が抜けても狂わない */
  sent: number;
  /** 時間がたつと自然に湧くおじゃまの残り時間 */
  riseT: number;
  /** 置けないまま必殺技待ちになってからの秒数 */
  stuckT: number;
  jams: { cells: number[]; t: number }[];
}

export interface Gone { i: number; cell: Cell; delay: number }
export type GameEvent =
  | { t: 'place'; cells: number[]; c: number }
  | { t: 'clear'; gone: Gone[]; rows: number[]; cols: number[]; n: number; score: number; combo: number; cause: 'line' | 'auto' | 'skill' | 'rescue'; at?: number }
  | { t: 'crack'; i: number }
  | { t: 'special'; k: Kind; i: number; delay: number }
  | { t: 'warn'; cells: number[] }
  | { t: 'erode'; cells: number[] }
  | { t: 'blocked'; i: number }
  | { t: 'skill'; k: Skill }
  | { t: 'energyFull' }
  | { t: 'awaken' } | { t: 'awakenEnd' }
  | { t: 'limitBreak' } | { t: 'allClear' } | { t: 'lastChance' }
  | { t: 'chaosWarn'; k: ChaosKind } | { t: 'chaos'; k: ChaosKind; cells: number[]; row?: number }
  | { t: 'comboEnd' } | { t: 'refill' } | { t: 'levelUp'; level: number }
  | { t: 'attack'; sent: number; cancel: number; at: number }
  | { t: 'incoming'; n: number }
  | { t: 'jamWarn'; cells: number[] } | { t: 'jam'; cells: number[] }
  | { t: 'stuck' } | { t: 'over'; reason: OverReason };
