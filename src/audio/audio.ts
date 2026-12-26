/** 音はすべて WebAudio でその場で合成する。音声ファイルは使わない */
type Osc = OscillatorType;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
const PENTA = [0, 3, 5, 7, 10];
/** 8小節のコード進行（ルート音, 構成音） D minor */
const SONG: [number, number[]][] = [
  [38, [62, 65, 69, 72]], [38, [62, 65, 67, 72]], [34, [58, 62, 65, 69]], [36, [60, 64, 67, 70]],
  [31, [58, 62, 67, 69]], [38, [57, 62, 65, 69]], [39, [58, 63, 67, 70]], [33, [57, 61, 64, 67]],
];
/** ポップ用：C majorの明るい進行 */
const SONG_POP: [number, number[]][] = [
  [36, [60, 64, 67, 71]], [43, [59, 62, 67, 71]], [33, [60, 64, 69, 72]], [40, [59, 64, 67, 71]],
  [41, [57, 60, 65, 69]], [36, [60, 64, 67, 72]], [38, [57, 62, 65, 69]], [43, [59, 62, 65, 67]],
];
const MAJOR = [0, 2, 4, 7, 9];
const LEAD_POP: [number, number, number][] = [[0, 76, 3], [4, 79, 3], [8, 84, 4], [14, 83, 2], [16, 79, 4], [22, 76, 3], [28, 74, 3], [32, 72, 3], [36, 76, 3], [40, 81, 5], [48, 79, 3], [52, 77, 3], [56, 74, 6]];
const ARP = [0, 2, 1, 3, 2, 1, 3, 0, 2, 3, 1, 2, 0, 3, 2, 1];
const BASS = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0];
/** 後半4小節にだけ出る主旋律（16分位置, 音, 長さ） */
const LEAD: [number, number, number][] = [
  [0, 74, 5], [6, 77, 4], [12, 76, 3], [16, 74, 6], [24, 69, 6], [32, 70, 5], [38, 74, 4], [44, 79, 3], [48, 76, 8], [58, 73, 5],
];

export class Sound {
  private ctx: AudioContext | null = null;
  private out!: GainNode; private bgm!: GainNode; private sfx!: GainNode; private verb!: ConvolverNode; private filt!: BiquadFilterNode;
  private noiseBuf!: AudioBuffer;
  private timer = 0; private next = 0; private pos = 0;
  bgmOn = true; sfxOn = true; vibeOn = true;
  /** 0 メニュー / 1 プレイ / 2 覚醒 */
  mood: 0 | 1 | 2 = 0;
  danger = 0;
  /** ポップなスキンのときは、曲と効果音を長調の可愛い音に替える */
  pop = false;

  /** iOS では指の操作の中で呼ぶ必要がある。何度呼んでもよい */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try { this.build(new AC({ latencyHint: 'interactive' })); } catch { return; }
    }
    if (this.ctx!.state !== 'running') this.ctx!.resume().catch(() => {});
  }
  suspend() { this.ctx?.suspend().catch(() => {}); }
  resume() { if (this.ctx && !document.hidden) this.ctx.resume().catch(() => {}); }
  get state() { return this.ctx?.state ?? 'none'; }

  private build(c: AudioContext) {
    this.ctx = c;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5;
    this.out = c.createGain(); this.out.gain.value = 0.8; this.out.connect(comp).connect(c.destination);
    this.filt = c.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.frequency.value = 9000;
    this.bgm = c.createGain(); this.bgm.gain.value = this.bgmOn ? 0.34 : 0; this.bgm.connect(this.filt).connect(this.out);
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxOn ? 0.75 : 0; this.sfx.connect(this.out);
    const len = c.sampleRate;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, Math.floor(c.sampleRate * 1.6), c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / a.length, 3); }
    this.verb = c.createConvolver(); this.verb.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.35; this.verb.connect(wet).connect(this.out);
    this.next = c.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }
  dispose() { clearInterval(this.timer); this.ctx?.close().catch(() => {}); this.ctx = null; }

  apply(bgm: boolean, sfx: boolean, vibe: boolean) {
    this.bgmOn = bgm; this.sfxOn = sfx; this.vibeOn = vibe;
    if (!this.ctx) return;
    this.bgm.gain.setTargetAtTime(bgm ? 0.34 : 0, this.ctx.currentTime, 0.05);
    this.sfx.gain.setTargetAtTime(sfx ? 0.75 : 0, this.ctx.currentTime, 0.02);
  }
  vibrate(p: number | number[]) { if (this.vibeOn) try { navigator.vibrate?.(p); } catch { /* 非対応 */ } }

  // ---------- 合成の部品 ----------
  private tone(f: number, dur: number, o: { type?: Osc; vol?: number; at?: number; to?: number; dest?: AudioNode; wet?: boolean; att?: number; cut?: number; det?: number } = {}) {
    const c = this.ctx!; const t = o.at ?? c.currentTime;
    const osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type ?? 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    if (o.det) osc.detune.value = o.det;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(o.vol ?? 0.3, t + (o.att ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let head: AudioNode = osc;
    if (o.cut) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = o.cut; b.Q.value = 4; osc.connect(b); head = b; }
    head.connect(g).connect(o.dest ?? this.sfx);
    if (o.wet && this.sfxOn) g.connect(this.verb);
    osc.start(t); osc.stop(t + dur + 0.02);
  }
  private noise(dur: number, o: { vol?: number; at?: number; type?: BiquadFilterType; f?: number; to?: number; q?: number; dest?: AudioNode; wet?: boolean } = {}) {
    const c = this.ctx!; const t = o.at ?? c.currentTime;
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; b.type = o.type ?? 'bandpass'; b.Q.value = o.q ?? 1;
    b.frequency.setValueAtTime(o.f ?? 2000, t);
    if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    g.gain.setValueAtTime(o.vol ?? 0.3, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(o.dest ?? this.sfx);
    if (o.wet && this.sfxOn) g.connect(this.verb);
    s.start(t, Math.random() * 0.4); s.stop(t + dur + 0.02);
  }
  private get on() { return !!this.ctx && this.sfxOn && this.ctx.state === 'running'; }
  private get now() { return this.ctx!.currentTime; }

  // ---------- 効果音 ----------
  ui() { if (this.on) { this.tone(880, 0.07, { type: 'triangle', vol: 0.18 }); this.tone(1320, 0.09, { type: 'sine', vol: 0.12, at: this.now + 0.03 }); } }
  /** 揃う位置に来た合図 */
  hot(n: number) { this.vibrate(8); if (this.on) for (let i = 0; i <= Math.min(4, n); i++) this.tone(midi((this.pop ? 79 : 81) + (this.pop ? MAJOR : PENTA)[i]), 0.13, { type: 'triangle', vol: 0.11, at: this.now + i * 0.035, wet: true }); }
  /** 光がゲージに届くたび、音階を登る */
  orb(n: number) { if (this.on && n < 24) { const s = this.pop ? MAJOR : PENTA; this.tone(midi(74 + Math.floor(n / 5) * 12 % 36 + s[n % 5]), 0.1, { vol: 0.085, wet: true }); } }
  pick() { if (this.on) this.tone(520, 0.08, { type: 'triangle', vol: 0.16, to: 780 }); }
  rotate() { if (this.on) { this.tone(700, 0.06, { type: 'square', vol: 0.05 }); this.tone(1050, 0.07, { type: 'triangle', vol: 0.12, at: this.now + 0.03 }); } }
  place() { this.vibrate(12); if (!this.on) return; if (this.pop) { this.tone(260, 0.11, { vol: 0.5, to: 620 }); this.tone(130, 0.1, { vol: 0.35, to: 70 }); return; } this.tone(190, 0.12, { vol: 0.5, to: 80 }); this.noise(0.05, { f: 3800, vol: 0.18 }); this.tone(1240, 0.09, { type: 'triangle', vol: 0.07 }); }
  bad() { if (this.on) { this.tone(190, 0.12, { type: 'sawtooth', vol: 0.1, cut: 900 }); this.tone(150, 0.16, { type: 'sawtooth', vol: 0.1, cut: 800, at: this.now + 0.07 }); } }
  /** コンボ数だけ音階を登る */
  clear(n: number, combo: number, awake: boolean) {
    this.vibrate(n >= 3 ? [30, 30, 60] : 28);
    if (!this.on) return;
    const k = Math.max(0, combo - 1), base = (this.pop ? 60 : 62) + Math.min(24, Math.floor(k / 5) * 12 + (this.pop ? MAJOR : PENTA)[k % 5]);
    this.noise(0.35, { f: 6000, to: 900, vol: 0.22, wet: true });
    this.tone(120, 0.28, { vol: 0.5, to: 45 });
    if (n >= 2) { this.tone(70, 0.5, { vol: 0.75, to: 30 }); this.noise(0.6, { type: 'lowpass', f: 1800, to: 90, vol: 0.32, wet: true }); }
    const notes = (this.pop ? [0, 7, 12, 16, 19, 24] : [0, 7, 12, 15, 19, 24]).slice(0, 2 + Math.min(4, n));
    notes.forEach((d, i) => {
      this.tone(midi(base + d), 0.42, { type: awake && !this.pop ? 'sawtooth' : 'triangle', vol: awake && !this.pop ? 0.13 : 0.2, at: this.now + i * 0.045, wet: true, cut: awake ? 5200 : undefined });
      if (combo >= 5) this.tone(midi(base + d + 12), 0.3, { type: 'sine', vol: 0.1, at: this.now + 0.03 + i * 0.045, wet: true });
    });
    for (let i = 0; i < 4; i++) this.noise(0.05, { type: 'highpass', f: 7000 + i * 900, vol: 0.09, at: this.now + 0.05 + i * 0.04 });
  }
  boom(big = false) { if (big) this.vibrate([50, 30, 90]); if (!this.on) return; this.noise(big ? 0.9 : 0.45, { type: 'lowpass', f: big ? 2400 : 1500, to: 70, vol: 0.6, wet: true }); this.tone(big ? 130 : 160, big ? 0.7 : 0.35, { vol: 0.7, to: 28 }); }
  bolt() { if (!this.on) return; for (let i = 0; i < 5; i++) this.noise(0.06, { type: 'highpass', f: 2500 + Math.random() * 4000, vol: 0.3, at: this.now + i * 0.035, wet: true }); this.tone(1800, 0.25, { type: 'sawtooth', vol: 0.12, to: 90 }); }
  ice() { if (this.on) [84, 91, 96, 103].forEach((n, i) => this.tone(midi(n), 0.7, { vol: 0.12, at: this.now + i * 0.06, wet: true })); }
  rainbow() { if (this.on) [62, 65, 69, 74, 77, 81, 86].forEach((n, i) => this.tone(midi(n), 0.3, { type: 'triangle', vol: 0.14, at: this.now + i * 0.04, wet: true })); }
  attack(n: number) { this.vibrate(20); if (!this.on) return; for (let i = 0; i < Math.min(6, 1 + n); i++) this.tone(420 + i * 130, 0.2, { type: 'sawtooth', vol: 0.09, to: 1500 + i * 160, cut: 4200, at: this.now + i * 0.05, wet: true }); }
  incoming(n: number) { this.vibrate(n > 4 ? [30, 20, 50] : 25); if (this.on) { this.tone(740, 0.5, { type: 'sawtooth', vol: 0.12, to: 130, cut: 1800, wet: true }); this.tone(90, 0.3, { vol: 0.4, to: 45, at: this.now + 0.4 }); } }
  count(go: boolean) { if (this.on) this.tone(go ? 1046 : 523, go ? 0.5 : 0.16, { type: 'square', vol: 0.12, cut: 3600, wet: true }); }
  warn() { if (this.on) { this.tone(330, 0.1, { type: 'square', vol: 0.05, cut: 1600 }); this.tone(311, 0.14, { type: 'square', vol: 0.05, cut: 1600, at: this.now + 0.12 }); } }
  erode() { this.vibrate(20); if (this.on) { this.tone(96, 0.45, { type: 'sawtooth', vol: 0.26, to: 48, cut: 700 }); this.noise(0.4, { f: 500, to: 140, q: 3, vol: 0.35 }); } }
  blocked() { if (this.on) { this.tone(660, 0.12, { type: 'triangle', vol: 0.2 }); this.tone(990, 0.22, { type: 'triangle', vol: 0.2, at: this.now + 0.07, wet: true }); } }
  crack() { if (this.on) this.noise(0.12, { type: 'highpass', f: 3000, vol: 0.3 }); }
  full() { if (this.on) [69, 74, 81].forEach((n, i) => this.tone(midi(n), 0.35, { type: 'sawtooth', vol: 0.09, cut: 4000, at: this.now + i * 0.08, wet: true })); }
  skill(k: string) {
    this.vibrate([20, 20, 40]);
    if (!this.on) return;
    if (k === 'break') return this.boom(true);
    if (k === 'jam') { this.tone(300, 0.5, { type: 'sawtooth', vol: 0.16, to: 1300, cut: 3200, wet: true }); return this.noise(0.4, { f: 900, to: 5000, q: 5, vol: 0.35, wet: true }); }
    if (k === 'freeze') { this.tone(1400, 1.1, { vol: 0.2, to: 180, wet: true }); return this.ice(); }
    if (k === 'reverse') { this.noise(0.5, { f: 400, to: 6000, q: 4, vol: 0.4, wet: true }); return this.tone(220, 0.45, { type: 'sawtooth', vol: 0.12, to: 1100, cut: 3000 }); }
    [50, 57, 62, 69, 74].forEach((n, i) => this.tone(midi(n), 0.6, { type: 'sawtooth', vol: 0.12, cut: 3500, at: this.now + i * 0.05, wet: true }));
  }
  awaken() {
    this.vibrate([40, 30, 40, 30, 120]);
    if (!this.on) return;
    this.noise(0.9, { type: 'bandpass', f: 200, to: 9000, q: 2, vol: 0.4, wet: true });
    [50, 62, 65, 69, 74, 77, 81, 86].forEach((n, i) => this.tone(midi(n), 1.5, { type: 'sawtooth', vol: 0.09, cut: 4500, at: this.now + 0.35 + i * 0.03, wet: true }));
    this.tone(80, 1.2, { vol: 0.7, to: 30, at: this.now + 0.35 });
  }
  limit() { this.vibrate([30, 20, 80]); if (!this.on) return; this.boom(); [57, 62, 69, 74, 81].forEach((n, i) => this.tone(midi(n), 0.7, { type: 'square', vol: 0.07, cut: 3800, at: this.now + i * 0.06, wet: true })); }
  record() { this.vibrate([30, 40, 30, 40, 90]); if (!this.on) return; [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => { this.tone(midi(n), 0.8, { type: 'triangle', vol: 0.18, at: this.now + i * 0.09, wet: true }); this.tone(midi(n - 12), 0.8, { type: 'sawtooth', vol: 0.05, cut: 3000, at: this.now + i * 0.09 }); }); }
  last() { this.vibrate([100, 50, 200]); if (!this.on) return; this.tone(60, 1.6, { type: 'sawtooth', vol: 0.3, to: 480, cut: 1500, wet: true }); this.boom(true); }
  over() { this.vibrate([80, 60, 200]); if (!this.on) return; [62, 58, 55, 50, 46, 38].forEach((n, i) => this.tone(midi(n), 0.9, { type: 'sawtooth', vol: 0.12, cut: 1400 - i * 160, at: this.now + i * 0.17, wet: true })); this.noise(1.6, { type: 'lowpass', f: 1200, to: 50, vol: 0.4, wet: true }); }
  heart(v: number) { if (v > 0.5) this.vibrate(18); if (!this.on) return; this.tone(62, 0.16, { vol: 0.5 + v * 0.35, to: 38 }); this.tone(54, 0.2, { vol: 0.35 + v * 0.3, to: 32, at: this.now + 0.17 }); }
  tickLow() { if (this.on) this.tone(1046, 0.08, { type: 'square', vol: 0.08, cut: 3000 }); }
  alarm() { if (this.on) { this.tone(523, 0.18, { type: 'sawtooth', vol: 0.09, cut: 2200 }); this.tone(392, 0.22, { type: 'sawtooth', vol: 0.09, cut: 2200, at: this.now + 0.19 }); } }

  // ---------- BGM ----------
  private schedule() {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    const bpm = this.mood === 2 ? 138 : 116 + this.danger * 12, dt = 60 / bpm / 4;
    while (this.next < c.currentTime + 0.18) { if (this.bgmOn) this.step(this.next, dt); this.next += dt; this.pos = (this.pos + 1) % 256; }
    this.filt.frequency.setTargetAtTime(this.mood === 0 ? 2600 : this.mood === 2 ? 14000 : 7000 - this.danger * 3500, c.currentTime, 0.4);
  }
  private step(t: number, dt: number) {
    const bar = Math.floor(this.pos / 16), s = this.pos % 16, [root, ch] = (this.pop ? SONG_POP : SONG)[bar % 8], second = bar >= 8;
    const d = this.bgm, m = this.mood; if (this.pop) return this.stepPop(t, dt, bar, s, root, ch, second);
    if (s === 0) for (const n of ch.slice(0, 3)) for (const det of [-7, 7]) this.tone(midi(n - 12), dt * 17, { type: 'sawtooth', vol: 0.045, att: 0.35, cut: 900, det, at: t, dest: d });
    if (m === 0 ? s % 4 === 0 : s % 2 === 0 || m === 2) {
      const n = ch[ARP[(s + bar * 3) % 16]] + (m === 2 || (second && s % 4 === 2) ? 12 : 0);
      this.tone(midi(n), dt * 2.4, { type: m === 2 ? 'sawtooth' : 'triangle', vol: m === 2 ? 0.07 : 0.13, cut: m === 2 ? 3600 : undefined, at: t, dest: d });
    }
    if (m === 0) return;
    if (BASS[s]) this.tone(midi(root), dt * 2.2, { type: 'sawtooth', vol: 0.26, cut: 420 + this.danger * 500, at: t, dest: d });
    if (s % 4 === 0) this.tone(150, 0.17, { vol: 0.62, to: 42, at: t, dest: d });
    if (s % 8 === 4) this.noise(0.13, { f: 1900, q: 0.7, vol: 0.26, at: t, dest: d });
    if (s % 4 === 2 || (m === 2 && s % 2 === 1)) this.noise(0.035, { type: 'highpass', f: 8500, vol: 0.14, at: t, dest: d });
    if (this.danger > 0.5 && s % 2 === 0) this.tone(midi(root + 24 + (s % 4 ? 1 : 0)), dt * 1.2, { type: 'square', vol: 0.045, cut: 1500, at: t, dest: d });
    if (second && bar % 8 >= 4) for (const [p, n, l] of LEAD) if (p === (bar % 4) * 16 + s) for (const det of [-5, 6]) this.tone(midi(n), dt * l, { type: 'sawtooth', vol: 0.05, att: 0.03, cut: 2600, det, at: t, dest: d });
  }
  /** 木琴と口笛風の、はずむ伴奏 */
  private stepPop(t: number, dt: number, bar: number, s: number, root: number, ch: number[], second: boolean) {
    const d = this.bgm, m = this.mood, pluck = (n: number, vol: number, len = 0.22) => { this.tone(midi(n), len, { type: 'triangle', vol, at: t, dest: d }); this.tone(midi(n + 12), len * 0.4, { vol: vol * 0.5, at: t, dest: d }); };
    if (m === 0 ? s % 4 === 0 : s % 4 === 2 || (s % 8 === 5) || (m === 2 && s % 2 === 0)) for (const n of m === 0 ? [ch[ARP[s]]] : ch.slice(0, 3)) pluck(n + (m === 2 ? 12 : 0), m === 0 ? 0.16 : 0.09, 0.16);
    if (m > 0 && s % 2 === 0) pluck(ch[ARP[(s + bar) % 16]] + 12, 0.07, 0.14);
    if (second || m === 2) for (const [p, n] of LEAD_POP) if (p === (bar % 4) * 16 + s) { this.tone(midi(n + (bar % 8 >= 4 && n === 84 ? -3 : 0)), dt * 3, { vol: 0.13, att: 0.02, at: t, dest: d }); }
    if (m === 0) return;
    if (s % 8 === 0 || s === 6 || s === 11) this.tone(midi(root + (s === 11 ? 7 : 0)), dt * 2.6, { type: 'triangle', vol: 0.42, at: t, dest: d });
    if (s % 4 === 0) this.tone(140, 0.14, { vol: 0.5, to: 48, at: t, dest: d });
    if (s % 8 === 4) this.noise(0.09, { f: 2600, q: 0.8, vol: 0.24, at: t, dest: d });
    if (s % 4 === 2 || m === 2) this.noise(0.025, { type: 'highpass', f: 9000, vol: 0.09, at: t, dest: d });
    if (this.danger > 0.5 && s % 2 === 0) this.tone(midi(root + 24 + (s % 4 ? 1 : 0)), dt * 1.2, { type: 'square', vol: 0.03, cut: 1500, at: t, dest: d });
  }
}
export const sound = new Sound();
