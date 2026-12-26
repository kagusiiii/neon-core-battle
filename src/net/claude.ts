import type { Channel, Net, Peer, Pub } from './types';

/** claude.ai のページが備えるリアルタイム通信（room）を使う */
interface RPeer { peer: string; sameTab: boolean; kind: string; presence: Pub }
interface Room { presence(p: Pub): Promise<void>; peers(): readonly RPeer[]; connected(): boolean; leave?(): Promise<void>; join?(n: string): Promise<Room>; onConnection(f: (c: boolean) => void, e?: (e: { code: string }) => void): () => void }
type Host = { use(n: string): Promise<unknown> };
export const claudeHost = () => (window as unknown as { claude?: Host }).claude;

const LOBBY = 'lobby';
export async function connectClaude(): Promise<Net | null> {
  const room = (await claudeHost()?.use('room').catch(() => null)) as Room | null;
  if (!room) return null;
  const ok = await new Promise<boolean>(res => {
    const t = setTimeout(() => res(room.connected()), 15000);
    room.onConnection(c => { if (c) { clearTimeout(t); res(true); } }, () => { clearTimeout(t); res(false); });
  });
  if (!ok) return null;
  const myId = async (r: Room) => { for (let k = 0; k < 50; k++) { const m = r.peers().find(p => p.sameTab); if (m) return m.peer; await new Promise(f => setTimeout(f, 100)); } throw new Error('no id'); };
  return {
    kind: 'claude',
    async join(name) {
      // 部屋を分けられない環境では、全体の部屋で合言葉を付けて見分ける
      let r = room, shared = true;
      if (name !== LOBBY && room.join) try { r = await room.join(name); shared = false; } catch { r = room; }
      const me = await myId(r); let mine: Pub = {};
      const put = (p: Pub) => { r.presence(p).catch(() => {}); };
      if (shared) put({ rm: name });
      return {
        me,
        set(p) { mine = { ...mine, ...p }; put(p); },
        peers: () => r.peers().filter(p => p.kind === 'viewer' && (!shared || p.sameTab || p.presence.rm === name)).map((p): Peer => ({ id: p.peer, me: p.sameTab, data: p.sameTab ? mine : p.presence })),
        leave() { if (shared) put(Object.fromEntries([...Object.keys(mine), 'rm'].map(k => [k, null]))); else r.leave?.().catch(() => {}); },
      } satisfies Channel;
    },
  };
}
