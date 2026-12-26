export interface Rect { x: number; y: number; w: number; h: number }
export interface Layout { land: boolean; hud: Rect; bar: Rect; board: Rect; cs: number; skills: Rect; tray: Rect; slot: number; rival: Rect }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Canvas と DOM の両方が使う、画面割りの唯一の計算。相手の盤面(rival)を必ず画面内に置く */
export function computeLayout(W: number, H: number): Layout {
  if (W > H * 1.15 && H < 560) { // スマホ横向き
    const b = Math.floor((H - 12) / 8) * 8, x = Math.max(6, (W - b - 344) / 2), rx = x + b + 14, rw = Math.min(330, W - rx - 6), hh = clamp(H * 0.34, 100, 150);
    const hud = { x: rx, y: 4, w: rw, h: hh }, bar = { x: rx, y: hh + 8, w: rw, h: 26 }, sk = { x: rx, y: H - 54, w: rw, h: 48 }, ty = hh + 38, r = hh - 20;
    const tray = { x: rx, y: ty, w: rw, h: H - 58 - ty };
    return { land: true, hud, bar, board: { x, y: (H - b) / 2, w: b, h: b }, cs: b / 8, skills: sk, tray, slot: tray.w / 3, rival: { x: rx + rw - r, y: 22, w: r, h: r } };
  }
  const wide = W >= 820 && W > H * 1.05, w = Math.min(wide ? W * 0.5 : W, 560);
  const hudH = wide ? 64 : clamp(H * 0.178, 104, 164), barH = clamp(H * 0.036, 24, 32), skH = clamp(H * 0.074, 48, 64), trayMin = clamp(H * 0.145, 84, 160);
  const b = Math.floor(Math.min(w - 12, H - hudH - barH - skH - trayMin - 18) / 8) * 8, big = Math.round(b * 0.72), ox = wide ? (W - w - big - 40) / 2 : (W - w) / 2;
  const spare = Math.max(0, H - hudH - barH - b - skH - trayMin - 18), trayH = trayMin + Math.min(spare * 0.6, 50), gap = Math.min(14, Math.max(0, spare - (trayH - trayMin)) / 4);
  let y = 2 + gap * 0.6;
  const hud = { x: ox + 8, y, w: w - 16, h: hudH }; y += hudH + gap * 0.4;
  const bar = { x: ox + (w - b) / 2, y, w: b, h: barH }; y += barH + 5;
  const board = { x: ox + (w - b) / 2, y, w: b, h: b }; y += b + 6 + gap;
  const tray = { x: ox + 6, y, w: w - 12, h: trayH }, skills = { x: ox + 8, y: Math.min(H - skH - 5, y + trayH + gap * 0.6), w: w - 16, h: skH };
  const rs = hudH - 33, rival = wide ? { x: ox + w + 30, y: board.y + (b - big) / 2, w: big, h: big } : { x: hud.x + hud.w - rs, y: hud.y + 22, w: rs, h: rs };
  return { land: false, hud, bar, board, cs: b / 8, skills, tray, slot: tray.w / 3, rival };
}
