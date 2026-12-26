import { createElement, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { sound } from '../audio/audio';
import { Battle, LEVELS, type View } from '../battle/battle';
import { load, SKINS, store, THEMES, type Save, type Settings } from '../battle/store';
import { Game, SKILLS } from '../game/controller';
import type { Skill } from '../game/types';
import { claudeHost, connectClaude } from '../net/claude';
import { findMatch } from '../net/match';
import { cleanName, type Net } from '../net/types';
import { connectWs } from '../net/ws';
import { POP_SKINS } from '../render/pop';
import { paintBlock } from '../render/sprites';
import { makeBackdrop, POP_THEMES } from '../render/themes';
import { Icon } from './icons';

type SheetId = 'custom' | 'set' | 'help' | 'join' | 'cpu' | null;
type Link = 'wait' | 'on' | 'off';
const none = () => () => {};
const newCode = () => String(1000 + Math.floor(Math.random() * 9000));

export function App() {
  const [save, setSave] = useState<Save>(load), ref = useRef(save);
  const cv = useRef<HTMLCanvasElement>(null), inner = useRef<HTMLDivElement>(null), core = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null), [bt, setBt] = useState<Battle | null>(null), cur = useRef<Battle | null>(null);
  const [sheet, setSheet] = useState<SheetId>(null), [net, setNet] = useState<Net | null>(null), [link, setLink] = useState<Link>('wait');
  const [seek, setSeek] = useState<number | null>(null), stopSeek = useRef<(() => void) | null>(null), [msg, setMsg] = useState(''), busy = useRef(false);
  const view = useSyncExternalStore(bt?.subscribe ?? none, () => bt?.view ?? null), [paused, setPaused] = useState(false);
  const put = useCallback((s: Save) => { ref.current = s; store(s); setSave(s); }, []);

  useEffect(() => {
    const s0 = ref.current; sound.apply(s0.set.bgm, s0.set.sfx, s0.set.vibe);
    const g = new Game(cv.current!, inner.current!, s0.skin, { tick: dt => cur.current?.tick(dt), jam: at => cur.current?.jam(at), changed: () => cur.current?.publish(), over: () => cur.current?.down(), live: () => !!cur.current?.live });
    g.r.setTheme(s0.theme); g.r.calm = s0.set.calm || matchMedia('(prefers-reduced-motion: reduce)').matches; setGame(g);
    const un = () => sound.unlock(); window.addEventListener('pointerup', un); window.addEventListener('keydown', un);
    document.fonts?.load('800 20px Oxanium').catch(() => {}); document.fonts?.load('800 20px MochiyPop', 'あ').catch(() => {});
    if (location.hash === '#test') Object.assign(window, { __game: g, __battle: () => cur.current });
    let dead = false; const slow = setTimeout(() => setLink(l => (l === 'wait' ? 'off' : l)), 16000);
    (claudeHost() ? connectClaude() : connectWs()).catch(() => null).then(n => { if (dead) return; clearTimeout(slow); setNet(n); setLink(n ? 'on' : 'off'); });
    return () => { dead = true; g.destroy(); sound.dispose(); window.removeEventListener('pointerup', un); window.removeEventListener('keydown', un); };
  }, []);
  const home = !view, playing = view?.phase === 'play';
  useEffect(() => { if (game) { game.coreEl = !view || view.phase === 'wait' ? core.current : null; game.sheet = !!sheet; } });
  useEffect(() => game?.subscribe(() => setPaused(game.paused && !!game.e)), [game]);
  const isPop = POP_THEMES.has(save.theme);
  useEffect(() => { document.documentElement.classList.toggle('pop', isPop); document.querySelector('meta[name=theme-color]')?.setAttribute('content', isPop ? '#ffd9ec' : '#02030b'); }, [isPop]);
  useEffect(() => { sound.pop = POP_SKINS.has(save.skin); }, [save.skin]);
  const res = view?.phase === 'end' ? view.result : null;
  useEffect(() => { if (!res || res === 'draw') return; const c = ref.current, v = cur.current!.view; if (v.cpu) { if (res === 'win') { const i = LEVELS.findIndex(l => v.foe?.endsWith(l.name)), cpu = [...c.cpu]; cpu[i]++; put({ ...c, cpu }); } } else put({ ...c, rec: { w: c.rec.w + (res === 'win' ? 1 : 0), l: c.rec.l + (res === 'lose' ? 1 : 0) } }); }, [res, put]);

  const fail = (t: string) => { setMsg(t); setTimeout(() => setMsg(m => (m === t ? '' : m)), 4200); };
  const mk = () => { const b = new Battle(game!, ref.current.name || 'PLAYER'); cur.current?.leave(); cur.current = b; setBt(b); setSheet(null); return b; };
  const enter = async (code: string) => {
    if (busy.current) return; busy.current = true; sound.unlock(); sound.ui();
    try { const ch = await net!.join('r' + code.toLowerCase()); mk().online(ch, code); } catch { fail('部屋に入れませんでした。満員か、通信が不安定です。'); }
    busy.current = false;
  };
  const cancelSeek = () => { stopSeek.current?.(); stopSeek.current = null; setSeek(null); };
  const random = () => { sound.ui(); setSeek(0); stopSeek.current = findMatch(net!, c => { stopSeek.current = null; setSeek(null); enter(c); }, n => { if (n < 0) { cancelSeek(); fail('マッチングに接続できませんでした。'); } else setSeek(n); }); };
  const quit = () => { sound.ui(); cur.current?.leave(); cur.current = null; setBt(null); setPaused(false); };
  const flip = (k: keyof Settings) => { const c = ref.current, set = { ...c.set, [k]: !c.set[k] }; put({ ...c, set }); sound.apply(set.bgm, set.sfx, set.vibe); game!.r.calm = set.calm; sound.ui(); if (k === 'vibe' && set.vibe) sound.vibrate(40); };
  const pick = (k: 'skin' | 'theme', id: string) => { put({ ...ref.current, [k]: id }); if (k === 'skin') game!.r.spr.set(id); else game!.r.setTheme(id); sound.ui(); };
  const look = (pop: boolean) => {
    const c = ref.current; if (POP_THEMES.has(c.theme) === pop) return;
    const n = c.alt && POP_THEMES.has(c.alt.theme) === pop ? c.alt : pop ? { skin: 'jelly', theme: 'sweets' } : { skin: 'crystal', theme: 'void' };
    put({ ...c, ...n, alt: { skin: c.skin, theme: c.theme } }); game!.r.spr.set(n.skin); game!.r.setTheme(n.theme); sound.pop = POP_SKINS.has(n.skin); sound.unlock(); sound.rainbow();
  };
  const open = (id: SheetId) => { sound.ui(); setSheet(id); }, close = useCallback(() => { sound.ui(); setSheet(null); }, []);
  const off = link !== 'on';

  return <>
    <canvas ref={cv} className="cv" /><div className="safe"><div ref={inner} className="inner" /></div>
    {home && seek === null && <main className="menu" inert={!!sheet}>
      <div className="top"><label className="nm"><span>なまえ</span><input id="name" value={save.name} placeholder="PLAYER" maxLength={10} autoComplete="off" enterKeyHint="done" onChange={e => put({ ...ref.current, name: e.target.value })} onBlur={e => put({ ...ref.current, name: cleanName(e.target.value) })} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} /></label>
        {claudeHost() && createElement('claude-share', { class: 'sharebtn' })}
        <button className="ib look" data-look aria-label={isPop ? 'ネオンに着せ替え' : 'ポップに着せ替え'} onClick={() => look(!isPop)}><Icon n={isPop ? 'neon' : 'heart'} s={22} /></button><button className="ib q" aria-label="遊び方" onClick={() => open('help')}>?</button></div>
      <h1>NEON CORE<small>オンライン対戦</small></h1>
      <div className="core" ref={core} />
      <p className={'link ' + link} role="status">{link === 'on' ? 'オンライン' : link === 'wait' ? '通信の準備中…' : 'オンライン対戦につながりません'}{link === 'off' && <small>{claudeHost() ? 'この版は、Claudeにログインしていて、作者に個別に招待された人だけが対戦できます。CPU対戦はこのまま遊べます。' : '対戦サーバーが見つかりません。CPU対戦はこのまま遊べます。'}</small>}</p>
      <div className="modes">
        <button className="m classic" data-act="make" disabled={off} onClick={() => enter(newCode())}><Icon n="friend" s={28} /><div><b>部屋をつくる</b><span>合言葉を友だちに伝えて対戦</span></div></button>
        <button className="m chaos" data-act="join" disabled={off} onClick={() => open('join')}><Icon n="exit" s={26} /><div><b>合言葉で入る</b><span>4けたの数字</span></div></button>
        <button className="m daily" data-act="random" disabled={off} onClick={random}><Icon n="globe" s={26} /><div><b>だれかと対戦</b><span>自動で相手をさがす</span></div></button>
        <button className="m time wide" data-act="cpu" onClick={() => open('cpu')}><Icon n="cpu" s={26} /><div><b>CPUと対戦</b><span>{save.cpu.some(Boolean) ? LEVELS.map((l, i) => `${l.name} ${save.cpu[i]}勝`).join('・') : '通信なしで練習'}</span></div></button>
      </div>
      <nav className="n2"><button data-nav="custom" onClick={() => open('custom')}><Icon n="custom" /><span>着せ替え</span></button><button data-nav="set" onClick={() => open('set')}><Icon n="set" /><span>設定</span></button><div className="rec"><b>{save.rec.w}勝 {save.rec.l}敗</b><span>オンライン戦績</span></div></nav>
    </main>}
    {seek !== null && <Center title="相手をさがしています"><p className="note">{seek <= 1 ? '待っているのは、いまあなただけです' : `${seek}人が待っています`}</p><i className="spin" /><button className="btn" onClick={() => { sound.ui(); cancelSeek(); }}>やめる</button></Center>}
    {view?.phase === 'wait' && <Room v={view} me={save.name || 'PLAYER'} core={core} ready={() => { sound.unlock(); sound.ui(); bt!.ready(); }} quit={quit} />}
    {view && game && playing && <Hud game={game} v={view} me={save.name || 'PLAYER'} quit={() => (view.cpu ? game.pause(true) : setSheet('set'))} />}
    {view?.cpu && paused && <Center title="PAUSE"><button className="btn pri" onClick={() => { sound.ui(); game!.pause(false); }}>再開</button><Toggles set={save.set} on={flip} /><button className="btn" onClick={quit}>やめる</button></Center>}
    {view?.phase === 'end' && <Result v={view} me={save.name || 'PLAYER'} again={() => { sound.unlock(); sound.ui(); bt!.ready(); }} quit={quit} />}
    {msg && <div className="toast" role="alert">{msg}</div>}
    {sheet === 'join' && <Sheet title="合言葉で入る" onClose={close}><Join go={enter} /></Sheet>}
    {sheet === 'cpu' && <Sheet title="CPUと対戦" onClose={close}><div className="pickrow">{LEVELS.map((l, i) => <button key={l.name} className="btn" data-cpu={i} onClick={() => { sound.unlock(); sound.ui(); mk().vsCpu(i); }}>{l.name}<small>{save.cpu[i]}勝</small></button>)}</div></Sheet>}
    {sheet === 'custom' && <Sheet title="着せ替え" onClose={close}><Custom save={save} set={pick} look={look} pop={isPop} /></Sheet>}
    {sheet === 'set' && <Sheet title="設定" onClose={close}><Toggles set={save.set} on={flip} />{playing && <><p className="note">対戦は進行中です。降参すると負けになります。</p><button className="btn" data-act="giveup" onClick={() => { setSheet(null); game!.e?.concede(); }}>降参する</button></>}</Sheet>}
    {sheet === 'help' && <Sheet title="遊び方" onClose={close}><Help /></Sheet>}
  </>;
}

const Center = ({ title, children }: { title: string; children: ReactNode }) => <div className="pause" role="dialog" aria-modal="true" aria-label={title}><div><h2>{title}</h2>{children}</div></div>;
function Room({ v, me, core, ready, quit }: { v: View; me: string; core: React.RefObject<HTMLDivElement | null>; ready: () => void; quit: () => void }) {
  const q = v.code.startsWith('q'), [copied, setCopied] = useState(false);
  return <main className="menu room">
    <div className="top"><button className="ib" aria-label="部屋を出る" onClick={quit}><Icon n="close" /></button><div className="lv" /></div>
    {!q && <div className="code"><span>合言葉</span><b data-testid="code">{v.code}</b><button className="btn" onClick={() => navigator.clipboard?.writeText(`NEON CORE 対戦の合言葉は ${v.code} です`).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => {})}>{copied ? 'コピーしました' : 'コピー'}</button></div>}
    <div className="core" ref={core} />
    <div className="duo"><div className={v.meReady ? 'ok' : ''}><b>{me}</b><span>{v.meReady ? '準備OK' : 'あなた'}</span></div><em>{v.wins[0]} - {v.wins[1]}</em><div className={v.foeReady ? 'ok' : ''}>{v.foe ? <><b data-testid="foe">{v.foe}</b><span>{v.foeReady ? '準備OK' : '準備中'}</span></> : <><b>…</b><span>{v.full ? 'この部屋は満員です' : '相手を待っています'}</span></>}</div></div>
    <button className="btn pri big" data-act="ready" disabled={!v.foe || v.meReady} onClick={ready}>{!v.foe ? '相手を待っています' : v.meReady ? '相手の準備を待っています' : '準備OK'}</button>
  </main>;
}
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const box = (r: { x: number; y: number; w: number; h: number }) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
const NAME: Record<string, string> = { break: 'BREAK', jam: 'JAM', reverse: 'REVERSE', over: 'OVERDRIVE' };
function Hud({ game, v, me, quit }: { game: Game; v: View; me: string; quit: () => void }) {
  const h = useSyncExternalStore(game.subscribe, () => game.hud), cut = useSyncExternalStore(game.subscribe, () => game.cut);
  if (!h) return null; const L = game.r.L, full = h.energy >= 100, on = (i: number) => !!(h.can & (1 << i));
  const stars = (n: number) => <span className="wins">{n}勝</span>;
  return <div className="hud">
    <div className="vsl" style={{ left: L.hud.x, top: L.hud.y, width: Math.max(150, (L.rival.x > L.hud.x + L.hud.w ? L.hud.w : L.rival.x - L.hud.x) - 12), height: L.hud.h }}>
      <button className="ib" aria-label={v.cpu ? '一時停止' : '設定と降参'} onClick={quit}><Icon n={v.cpu ? 'pause' : 'set'} /></button>
      <div className="mine"><b>{me}</b>{stars(v.wins[0])}</div>
      <div className="clock" data-testid="clock">{mmss(h.elapsed)}</div>
      <div className={'shield s' + h.rescueState} role="img" aria-label={['ラストチャンス充填中', 'ラストチャンス使用可能', 'ラストチャンス使用済み'][h.rescueState]}><Icon n="shield" s={26} /><i style={{ clipPath: `inset(${h.rescueState === 1 ? 0 : 100 - (h.rescueState ? 0 : h.rescue / 15) * 84 - 8}% 0 0 0)` }}><Icon n="shield" s={26} /></i></div>
      {v.weak && <div className="weak">相手の通信が不安定です</div>}
    </div>
    <div className="foe" style={{ left: L.rival.x, width: L.rival.w, top: L.rival.y - 22 }}><b>{v.cpu ? 'CPU' : v.foe}</b>{stars(v.wins[1])}</div>
    <div className="foebar" style={{ left: L.rival.x, width: L.rival.w, top: L.rival.y + L.rival.h + 2 }}><i style={{ width: h.foeEnergy + '%' }} /></div>
    {h.aiming && <div className="tip" style={{ left: L.board.x, width: L.board.w, top: L.board.y - 34 }}>{h.aiming === 'jam' ? '相手の盤面：置く場所をタップ' : '壊す場所をタップ'}</div>}
    {h.stuck > 0 && <div className="tip hotip" style={{ left: L.board.x, width: L.board.w, top: L.board.y + L.board.h / 2 - 34 }}>必殺技で脱出！ {h.stuck}</div>}
    <div className={'skills' + (full ? ' full' : '') + (h.stuck ? ' stuck' : '')} style={box(L.skills)}>{SKILLS.map((k: Skill, i) => <button key={k} data-skill={k} className={`sk ${k}` + (on(i) ? ' on' : '') + (h.aiming === k ? ' aim' : '')} aria-label={NAME[k]} aria-disabled={!on(i)} onClick={() => game.skill(k)}><i style={{ transform: `scaleY(${h.energy / 100})` }} /><Icon n={k} s={24} /><span>{NAME[k]}</span></button>)}</div>
    {cut && <div key={cut.id} className={'cut ' + cut.kind} style={{ top: L.board.y + L.board.h / 2, ['--w' as string]: Math.min(L.board.w, 520) + 'px' }} role="status">{cut.kind === 'awaken' && <><u /><u /><u /></>}<div className="band"><strong>{cut.text}</strong>{cut.sub && <em>{cut.sub}</em>}</div></div>}
  </div>;
}
function Result({ v, me, again, quit }: { v: View; me: string; again: () => void; quit: () => void }) {
  return <div className={'result ' + v.result} role="dialog" aria-modal="true" aria-label="結果"><div className="ri">
    <h2 data-testid="result">{v.result === 'win' ? 'WIN!' : v.result === 'lose' ? 'LOSE' : 'DRAW'}</h2>{v.lost && <p className="note">相手との通信が切れました</p>}
    <div className="duo"><div><b>{me}</b></div><em>{v.wins[0]} - {v.wins[1]}</em><div><b>{v.foe}</b></div></div>
    <div className="tiles four"><div><b>{v.sent}</b><span>送ったおじゃま</span></div><div><b>{v.got}</b><span>受けたおじゃま</span></div><div><b>{v.combo}</b><span>最大コンボ</span></div><div><b>{mmss(v.sec)}</b><span>時間</span></div></div>
    <p className="note">{v.cpu ? '' : v.foeReady ? '相手は再戦の準備OK' : ''}</p>
    <div className="acts"><button className="pri" data-act="again" onClick={again}>もう一度</button><button onClick={quit}>やめる</button></div></div></div>;
}
function Join({ go }: { go: (c: string) => void }) {
  const [c, setC] = useState('');
  return <form className="join" onSubmit={e => { e.preventDefault(); if (c.length === 4) go(c); }}><input id="code" aria-label="合言葉" inputMode="numeric" pattern="[0-9]*" autoComplete="off" autoFocus placeholder="0000" value={c} onChange={e => setC(e.target.value.normalize('NFKC').replace(/\D/g, '').slice(0, 4))} /><button className="btn pri" disabled={c.length !== 4}>入る</button></form>;
}
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return <div className="sheet" role="dialog" aria-modal="true" aria-label={title}><div className="sh"><h2>{title}</h2><button className="ib" aria-label="閉じる" onClick={onClose}><Icon n="close" /></button></div><div className="sc">{children}</div></div>;
}
function Toggles({ set, on }: { set: Settings; on: (k: keyof Settings) => void }) {
  return <div className="tg">{([['bgm', 'BGM'], ['sfx', '効果音'], ['vibe', '振動'], ['calm', '点滅と揺れを控えめに']] as [keyof Settings, string][]).map(([k, n]) => <button key={k} role="switch" data-set={k} aria-checked={set[k]} onClick={() => on(k)}><span>{n}{k === 'vibe' && !('vibrate' in navigator) && <small>この端末のブラウザは非対応</small>}</span><i /></button>)}</div>;
}
function Pic({ id, skin }: { id: string; skin: boolean }) {
  const r = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const g = r.current!.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 180, 120); if (!skin) { g.drawImage(makeBackdrop(id, 360, 300, 0.5), 0, 0, 180, 120); return; } for (let c = 0; c < 6; c++) { g.setTransform(1, 0, 0, 1, 6 + (c % 3) * 57, 4 + ((c / 3) | 0) * 57); paintBlock(g, 54, c, id); } }, [id, skin]);
  return <canvas ref={r} width={180} height={120} />;
}
function Custom({ save, set, look, pop }: { save: Save; set: (k: 'skin' | 'theme', id: string) => void; look: (p: boolean) => void; pop: boolean }) {
  const grid = (k: 'skin' | 'theme', l: { id: string; name: string }[]) => <div className="grid">{l.map(u => <button key={u.id} data-pick={u.id} aria-pressed={save[k] === u.id} onClick={() => set(k, u.id)}><Pic id={u.id} skin={k === 'skin'} /><b>{u.name}</b></button>)}</div>;
  return <><div className="looks"><button aria-pressed={!pop} onClick={() => look(false)}><Icon n="neon" />ネオン</button><button aria-pressed={pop} onClick={() => look(true)}><Icon n="heart" />ポップ</button></div><h3>ブロック</h3>{grid('skin', SKINS)}<h3>背景</h3>{grid('theme', THEMES)}</>;
}
function Help() {
  const it: [string, string, string][] = [
    ['classic', '置いて消す', 'ブロックを盤面へドラッグ。縦か横が1列そろうと消える。手持ちをタップすると90度回転。'], ['over', '攻撃', '2列以上まとめて消すか、続けて消すと、相手におじゃまを送る。多く消すほど強い。'],
    ['shield', '相殺', 'おじゃまが来ているときに攻撃すると、先に自分の分を打ち消す。'], ['survival', '予告を埋める', '赤いマスに4秒後おじゃまが落ちる。先にブロックを置けば防げる。'],
    ['jam', 'JAM', 'ゲージが満タンになったら、相手の盤面を開いて2×2のおじゃまを好きな場所に置ける。空いているマスにだけ入る。'], ['break', 'ほかの必殺技', 'BREAKは自分の3×3を破壊。REVERSEは手持ちを交換。OVERDRIVEは12秒間、攻撃が2倍。'],
    ['time', '決着', 'どこにも置けなくなった方が負け。30秒を過ぎると、両者におじゃまが自然に降り始め、だんだん激しくなる。'],
  ];
  return <ul className="help">{it.map(([i, a, b]) => <li key={a}><Icon n={i} s={30} /><div><b>{a}</b><p>{b}</p></div></li>)}</ul>;
}
