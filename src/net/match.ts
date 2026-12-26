import { hash } from '../game/rng';
import type { Channel, Net } from './types';

/** 待っている人どうしを、全員が同じ計算で2人ずつ組にする。仕切り役はいらない */
export function findMatch(net: Net, done: (code: string) => void, count: (n: number) => void): () => void {
  let ch: Channel | null = null, stop = false, timer = 0; const t0 = Date.now();
  const end = () => { stop = true; clearInterval(timer); const c = ch; ch = null; if (c) setTimeout(() => c.leave(), 0); };
  net.join('lobby').then(c => {
    if (stop) { c.leave(); return; } ch = c; c.set({ q: t0, w: '', go: '' });
    let going = false;
    timer = window.setInterval(() => {
      if (going || stop) return;
      const all = c.peers().map(p => ({ id: p.id, me: p.me, q: typeof p.data.q === 'number' ? p.data.q : 0, w: String(p.data.w ?? ''), go: String(p.data.go ?? '') })).filter(p => p.q > 0);
      count(all.length);
      const start = (code: string, w: string) => { going = true; c.set({ w, go: code }); setTimeout(() => { if (!stop) { end(); done(code); } }, 1500); }; // 相手が気づくまで少し残る
      const called = all.find(p => !p.me && p.w === c.me && /^q[a-z0-9]{4,12}$/.test(p.go)); if (called) { start(called.go, called.id); return; }
      const line = all.filter(p => !p.go).sort((a, b) => a.q - b.q || (a.id < b.id ? -1 : 1)), i = line.findIndex(p => p.me), mate = line[i ^ 1];
      if (i < 0) return;
      const mine = line[i]; if (mine.w !== (mate?.id ?? '')) c.set({ w: mate?.id ?? '' });
      if (mate && mate.w === c.me) start('q' + (hash([c.me, mate.id].sort().join() + Math.min(mine.q, mate.q)) >>> 0).toString(36).padStart(4, '0'), mate.id);
    }, 250);
  }, () => { if (!stop) count(-1); });
  return end;
}
