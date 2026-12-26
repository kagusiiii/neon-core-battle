import { cleanName } from '../net/types';
export interface Settings { bgm: boolean; sfx: boolean; vibe: boolean; calm: boolean }
export interface Save { v: 1; name: string; skin: string; theme: string; alt: { skin: string; theme: string } | null; set: Settings; rec: { w: number; l: number }; cpu: number[] }
const KEY = 'neon-core-battle/v1';
export const fresh = (): Save => ({ v: 1, name: '', skin: 'crystal', theme: 'void', alt: null, set: { bgm: true, sfx: true, vibe: true, calm: false }, rec: { w: 0, l: 0 }, cpu: [0, 0, 0] });
export function load(): Save { const f = fresh(); try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return d?.v === 1 ? { ...f, ...d, name: cleanName(d.name), set: { ...f.set, ...d.set }, rec: { ...f.rec, ...d.rec } } : f; } catch { return f; } }
export function store(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* 保存できない環境でも遊べる */ } }
const L = (s: string) => s.split(' ').map(x => { const [id, name] = x.split(':'); return { id, name: name.replace('_', ' ') }; });
export const SKINS = L('crystal:CRYSTAL jelly:ぷるぷるゼリー animal:どうぶつ candy:キャンディ donut:ドーナツ plasma:PLASMA circuit:CIRCUIT holo:HOLOGRAM royal:ROYAL_GOLD aurora:AURORA');
export const THEMES = L('void:VOID sweets:スイーツ sora:おそら party:パーティー nebula:NEBULA reactor:REACTOR abyss:ABYSS solar:SOLAR singularity:SINGULARITY');
