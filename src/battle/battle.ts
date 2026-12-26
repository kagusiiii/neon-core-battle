import { sound } from '../audio/audio';
import { botMove, botSkill } from '../game/bot';
import type { Game } from '../game/controller';
import { hash } from '../game/rng';
import { VsEngine } from '../game/vs';
import { decode, encode, read, type Channel, type Pub, type Snap } from '../net/types';

export const LEVELS = [{ name: 'よわい', sec: 4.6, sloppy: 26, skill: 0.25 }, { name: 'ふつう', sec: 2.9, sloppy: 10, skill: 0.7 }, { name: 'つよい', sec: 1.75, sloppy: 3, skill: 1 }];
/** 反応がこれだけ途絶えたら切断とみなす */
const LOST_MS = 12000;

export interface View {
  phase: 'wait' | 'play' | 'end'; cpu: boolean; code: string; foe: string | null; full: boolean;
  meReady: boolean; foeReady: boolean; wins: [number, number]; result: 'win' | 'lose' | 'draw' | null; lost: boolean; weak: boolean;
  sent: number; got: number; sec: number; combo: number;
}
const first: View = { phase: 'wait', cpu: false, code: '', foe: null, full: false, meReady: false, foeReady: false, wins: [0, 0], result: null, lost: false, weak: false, sent: 0, got: 0, sec: 0, combo: 0 };

/**
 * 1つの部屋での対戦。自分の盤面は自分だけが動かし、相手には最新の状態だけを見せる。
 * 攻撃は「このラウンドで送った累計」で伝わるので、途中の通信が抜けても数は合う。
 * 負けは負けた本人が宣言する。
 */
export class Battle {
  view = first; private subs = new Set<() => void>();
  private ch: Channel | null = null; private timer = 0; private foeId = ''; private foe: Snap | null = null;
  private rd = 1; private playing = 0; private seenSent = 0; private seenJam = 0; private jams: [number, number][] = []; private jamN = 0;
  private hb = 0; private lastHb = -1; private lastSeen = 0; private pubT = 0; private koAt = 0; private ko = 0; private winRd = 0; private endT = 0; private got = 0;
  private cpu: { e: VsEngine; lv: number; wait: number; seen: number } | null = null;

  constructor(private g: Game, private name: string) {}
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  private set(p: Partial<View>) { if ((Object.keys(p) as (keyof View)[]).some(k => p[k] !== this.view[k])) { this.view = { ...this.view, ...p }; this.subs.forEach(f => f()); } }

  // ---------- 部屋 ----------
  online(ch: Channel, code: string) {
    this.ch = ch; this.set({ ...first, code }); this.publish(true);
    this.timer = window.setInterval(() => this.poll(), 100);
  }
  vsCpu(lv: number) { this.set({ ...first, cpu: true, foe: 'CPU ' + LEVELS[lv].name }); this.cpu = { e: null!, lv, wait: 0, seen: 0 }; this.begin(1); }
  leave() { clearInterval(this.timer); clearTimeout(this.endT); this.ch?.leave(); this.ch = null; this.cpu = null; this.g.stop(); this.playing = 0; }
  get live() { return !!this.ch; }

  ready() {
    if (this.view.phase === 'play') return;
    if (this.cpu) { this.begin(this.rd + 1); return; }
    this.g.stop(); this.set({ meReady: true, phase: 'wait', result: null, lost: false }); this.publish(true); this.poll();
  }

  /** 相手の最新状態を見て、次の動きを決める（0.1秒ごと） */
  private poll() {
    const ch = this.ch; if (!ch) return;
    const others = ch.peers().filter(p => !p.me).map(p => ({ id: p.id, s: read(p.data) })), now = performance.now();
    let cur = others.find(p => p.id === this.foeId);
    if (!cur && !this.playing) {
      cur = others.find(p => p.s.vs === ch.me) ?? others.filter(p => !p.s.vs || !others.some(q => q.id === p.s.vs)).sort((a, b) => (a.id < b.id ? -1 : 1))[0];
      this.foeId = cur?.id ?? ''; if (cur) { this.lastHb = -1; this.lastSeen = now; this.set({ wins: [0, 0] }); sound.full(); } else this.set({ meReady: false });
      this.publish(true);
    }
    this.set({ full: !cur && others.length >= 2 });
    if (cur) {
      this.foe = cur.s; if (cur.s.hb !== this.lastHb) { this.lastHb = cur.s.hb; this.lastSeen = now; }
      if (this.playing) this.receive(cur.s);
      else {
        // 途中で入り直した相手とも、ラウンド番号を大きいほうへそろえる
        if (cur.s.rd > this.rd && this.view.phase !== 'play') { this.rd = cur.s.rd; this.publish(true); }
        if (this.view.meReady && cur.s.rd === this.rd && (cur.s.ready || cur.s.ph === 'play')) this.begin(this.rd);
      }
    }
    const gone = !cur || now - this.lastSeen > LOST_MS;
    this.set({ foe: cur?.s.name ?? (this.playing || this.view.phase === 'end' ? this.view.foe : null), foeReady: !!cur?.s.ready, weak: !!cur && now - this.lastSeen > 3000 });
    if (this.playing && gone && now - this.lastSeen > (cur ? LOST_MS : 6000)) { this.set({ lost: true }); this.end('win'); }
    if (!this.playing && gone && cur) { this.foeId = ''; }
    this.publish();
  }

  // ---------- 対戦 ----------
  private begin(rd: number) {
    this.rd = rd; this.playing = rd; this.ko = 0; this.koAt = 0; this.winRd = 0; this.seenSent = 0; this.seenJam = 0; this.jams = []; this.jamN = 0; this.got = 0; clearTimeout(this.endT);
    const seed = this.cpu ? (Math.random() * 2 ** 31) | 0 : hash([this.ch!.me, this.foeId].sort().join() + ':' + rd);
    if (this.cpu) { this.cpu.e = VsEngine.start(seed); this.cpu.wait = LEVELS[this.cpu.lv].sec + 3.6; this.cpu.seen = 0; }
    this.g.start(seed); this.g.rival(this.foeSnap()); this.set({ phase: 'play', result: null, lost: false, meReady: false }); this.publish(true);
  }
  private foeSnap(): Snap | null {
    if (!this.cpu) return this.foe && this.foe.rd === this.playing ? this.foe : { ...read({}), rd: this.playing };
    const s = this.cpu.e.s; return { ...read({}), name: 'CPU', rd: this.playing, ph: 'play', board: s.board, sent: s.vs!.sent, pend: s.vs!.pend, energy: Math.round(s.energy), combo: s.combo, awake: s.awakenT > 0, danger: s.stuck ? 100 : Math.round(this.cpu.e.danger() * 100), ko: s.over ? this.playing : 0 };
  }
  /** 累計の差だけを受け取る。前のラウンドの値は無視する */
  private receive(f: Snap) {
    if (f.rd !== this.playing) return;
    if (this.g.e && !this.g.e.s.over) {
      const n = Math.min(60, f.sent - this.seenSent); if (n > 0) { this.seenSent = f.sent; this.got += n; this.g.hit(n); }
      for (const [k, at] of f.jams) if (k > this.seenJam) { this.seenJam = k; this.got += 4; this.g.hitJam(at); }
    }
    if (f.win === this.playing && !this.ko) { this.end('lose'); return; } // 相手側で「こちらの切断」と判定された
    if (f.ko === this.playing) this.end(this.ko ? 'draw' : 'win');
  }
  tick(dt: number) {
    if (!this.playing) return;
    const c = this.cpu, me = this.g.e;
    if (c && me && this.g.playing) {
      const e = c.e, lv = LEVELS[c.lv];
      for (let t = Math.min(dt, 12); t > 0.0005 && !e.s.over; t -= 0.05) e.tick(Math.min(t, 0.05));
      if ((c.wait -= dt) <= 0 && !e.s.over) {
        c.wait = lv.sec * (0.65 + Math.random() * 0.7) * (e.danger() > 0.6 ? 0.8 : 1);
        if (e.s.stuck || Math.random() < lv.skill) { const at = botSkill(e, me.s.board); if (at !== null) { this.got += 4; this.g.hitJam(at); } }
        if (!e.s.over && !e.s.stuck) botMove(e, lv.sloppy);
      }
      e.drain();
      if (me.s.vs!.sent > c.seen) { e.receive(me.s.vs!.sent - c.seen); c.seen = me.s.vs!.sent; }
      this.receive(this.foeSnap()!);
    }
    this.g.rival(this.foeSnap());
    // 同時に倒れた場合に備え、少し待ってから負けを確定する
    if (this.koAt && performance.now() - this.koAt > 700) this.end('lose');
  }
  jam(at: number) { if (this.cpu) this.cpu.e.receiveJam(at); else { this.jams = [...this.jams, [++this.jamN, at] as [number, number]].slice(-4); this.publish(true); } }
  /** 自分が置けなくなった */
  down() { this.ko = this.playing; this.koAt = performance.now(); this.publish(true); }

  private end(r: 'win' | 'lose' | 'draw') {
    if (!this.playing) return;
    const e = this.g.e, w = this.view.wins; if (r === 'win') this.winRd = this.playing;
    this.playing = 0; this.koAt = 0; this.g.finish(r === 'draw' ? null : r === 'win');
    this.set({ result: r, wins: [w[0] + (r === 'win' ? 1 : 0), w[1] + (r === 'lose' ? 1 : 0)], sent: (e?.s.vs?.sent ?? 0) + this.jamN * 4, got: this.got, sec: Math.floor(e?.s.time ?? 0), combo: e?.s.st.maxCombo ?? 0 });
    this.publish(true); this.endT = window.setTimeout(() => { if (!this.cpu) this.rd++; this.set({ phase: 'end' }); this.publish(true); }, 1900);
  }

  // ---------- 送信 ----------
  /** 盤面は変わったときだけ、生存確認は1秒に1回。どちらも最新の状態を丸ごと送る */
  publish(now = false) {
    const ch = this.ch; if (!ch) return; const t = performance.now();
    if (!now && t - this.pubT < 90) return; this.pubT = t; if (!(this.playing && document.hidden)) this.hb = Math.floor(Date.now() / 1000) % 1e8; // 裏に回って止まっている間は、生存と名乗らない
    const s = this.playing || this.view.phase === 'play' ? this.g.e?.s : null;
    const p: Pub = { nm: this.name, vs: this.foeId, rd: this.playing || this.rd, ok: this.view.meReady, ph: this.playing ? 'play' : 'wait', ko: this.ko, wn: this.winRd, hb: this.hb };
    if (s) Object.assign(p, { b: encode(s.board), at: s.vs!.sent, jm: this.jams, pe: s.vs!.pend, en: Math.round(s.energy), co: s.combo, aw: s.awakenT > 0, dg: s.stuck ? 100 : Math.round(this.g.e!.danger() * 100) });
    const key = JSON.stringify(p); if (key === this.lastKey) return; this.lastKey = key; ch.set(p);
  }
  private lastKey = '';
}
export { decode };
