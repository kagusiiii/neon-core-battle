// 対戦の中継サーバー。Cloudflare Workers + Durable Objects で動く。
// 盤面の計算はせず、同じ合言葉の人どうしへ「最新の状態」を配るだけ。何も保存しない。
import { DurableObject } from 'cloudflare:workers';

const MAX = 4096, RATE = 40;

export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.peers = new Map(); }
  async fetch(req) {
    const u = new URL(req.url), name = decodeURIComponent(u.pathname.split('/').pop()), id = u.searchParams.get('id') ?? '';
    if (!/^[a-f0-9]{16}$/.test(id)) return new Response('bad id', { status: 400 });
    const [client, ws] = Object.values(new WebSocketPair());
    ws.accept();
    const limit = name === 'lobby' ? 300 : 4;
    if (this.peers.size >= limit && !this.peers.has(id)) { ws.close(4001, 'full'); return new Response(null, { status: 101, webSocket: client }); }
    this.peers.get(id)?.ws.close(4000, 'replaced');
    const me = { ws, data: null, n: 0, t: 0 }; this.peers.set(id, me);
    for (const [k, p] of this.peers) if (k !== id && p.data) ws.send(`{"id":"${k}","data":${p.data}}`);
    ws.addEventListener('message', e => {
      const now = Date.now(); if (now - me.t > 1000) { me.t = now; me.n = 0; }
      if (++me.n > RATE || typeof e.data !== 'string' || e.data.length > MAX) return;
      try { const v = JSON.parse(e.data); if (!v || typeof v !== 'object' || Array.isArray(v)) return; me.data = JSON.stringify(v); } catch { return; }
      this.cast(id, `{"id":"${id}","data":${me.data}}`);
    });
    const bye = () => { if (this.peers.get(id) === me) { this.peers.delete(id); this.cast(id, `{"id":"${id}","gone":1}`); } };
    ws.addEventListener('close', bye); ws.addEventListener('error', bye);
    return new Response(null, { status: 101, webSocket: client });
  }
  cast(from, text) { for (const [k, p] of this.peers) if (k !== from) try { p.ws.send(text); } catch { /* 切断処理に任せる */ } }
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/ws/ping') return new Response('neon-core');
    const m = u.pathname.match(/^\/ws\/([a-z0-9]{1,24})$/);
    if (!m) return env.ASSETS.fetch(req);
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
    const from = req.headers.get('Origin'); if (from && new URL(from).host !== u.host) return new Response('forbidden', { status: 403 });
    return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
  },
};
