import type { Channel, Net, Peer, Pub } from './types';

/** server/ の中継サーバーを使う。切れても自動でつなぎ直し、最新の状態を送り直す */
export async function connectWs(base = location.href): Promise<Net | null> {
  if (!/^https?:/.test(location.protocol)) return null;
  const url = (room: string) => { const u = new URL('ws/' + encodeURIComponent(room), base); u.protocol = u.protocol.replace('http', 'ws'); u.hash = ''; u.search = ''; return u.href; };
  const alive = await fetch(new URL('ws/ping', base), { cache: 'no-store' }).then(async r => r.ok && (await r.text()) === 'neon-core', () => false);
  if (!alive) return null;
  return {
    kind: 'ws',
    join: name => new Promise<Channel>((res, rej) => {
      const me = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
      let mine: Pub = {}, others = new Map<string, Pub>(), ws: WebSocket, closed = false, opened = false, timer = 0, tries = 0;
      const flush = () => { timer = 0; if (ws.readyState === 1) ws.send(JSON.stringify(mine)); };
      const open = () => {
        ws = new WebSocket(url(name) + '?id=' + me);
        ws.onopen = () => { opened = true; tries = 0; others = new Map(); flush(); res(ch); };
        ws.onmessage = ev => { try { const m = JSON.parse(ev.data); if (m.id === me) return; if (m.gone) others.delete(m.id); else if (m.data && typeof m.data === 'object') others.set(m.id, m.data); } catch { /* 壊れた通信は捨てる */ } };
        ws.onclose = ev => { if (closed) return; if (!opened && (ev.code === 4001 || tries >= 3)) { rej(new Error('full')); return; } setTimeout(open, Math.min(3000, 300 * 2 ** tries++)); };
      };
      const ch: Channel = {
        me,
        set(p) { mine = { ...mine, ...p }; for (const k in mine) if (mine[k] === null) delete mine[k]; if (!timer) timer = window.setTimeout(flush, 40); },
        peers: () => [{ id: me, me: true, data: mine } as Peer, ...[...others].map(([id, data]) => ({ id, me: false, data }))],
        leave() { closed = true; clearTimeout(timer); ws.close(1000); },
      };
      open();
    }),
  };
}
