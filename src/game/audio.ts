// Organic procedural Web Audio: wind, blade, koto/bell pentatonic chimes, taiko, wind chimes.

const YO = [0, 2, 5, 7, 9]; // Japanese Yo pentatonic
const HIRAJOSHI = [0, 2, 3, 7, 8];

function degree(scale: number[], i: number, root: number) {
  const oct = Math.floor(i / scale.length);
  const d = scale[((i % scale.length) + scale.length) % scale.length];
  return root * Math.pow(2, (d + 12 * oct) / 12);
}

class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  noise: AudioBuffer | null = null;
  muted = false;
  ambientOn = false;
  ambientGain: GainNode | null = null;
  private ambTimer = 0;

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02; // pink-ish
        d[i] = w * 0.6 + last * 3.2;
      }
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  private get t() { return this.ctx!.currentTime; }

  private env(g: GainNode, t0: number, a: number, peak: number, d: number) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  private noiseSrc(t0: number, dur: number) {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.start(t0, Math.random());
    s.stop(t0 + dur + 0.05);
    return s;
  }

  /** Filtered noise wind whoosh + crisp metallic blade draw. */
  dash(power = 1) {
    if (!this.ctx || !this.master) return;
    const c = this.ctx, t0 = this.t;
    const n = this.noiseSrc(t0, 0.5);
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(380, t0);
    bp.frequency.exponentialRampToValueAtTime(2600, t0 + 0.12);
    bp.frequency.exponentialRampToValueAtTime(520, t0 + 0.45);
    const g = c.createGain();
    this.env(g, t0, 0.05, 0.55 * power, 0.42);
    n.connect(bp).connect(g).connect(this.master);

    // shing: metallic partials with fast attack
    const base = 2350 + Math.random() * 300;
    [1, 1.51, 2.37, 3.11].forEach((m, i) => {
      const o = c.createOscillator();
      o.type = i === 0 ? "triangle" : "sine";
      o.frequency.setValueAtTime(base * m, t0);
      o.frequency.exponentialRampToValueAtTime(base * m * 1.35, t0 + 0.09);
      const og = c.createGain();
      this.env(og, t0, 0.004, 0.09 / (i + 1) * power, 0.22 + i * 0.05);
      o.connect(og).connect(this.master!);
      o.start(t0); o.stop(t0 + 0.6);
    });
    const hn = this.noiseSrc(t0, 0.12);
    const hp = c.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 5000;
    const hg = c.createGain();
    this.env(hg, t0, 0.003, 0.18, 0.1);
    hn.connect(hp).connect(hg).connect(this.master);
  }

  /** Koto pluck + bell harmonic. index = position in combo chain (pitch rises). */
  chime(index: number, delay = 0) {
    if (!this.ctx || !this.master) return;
    const c = this.ctx, t0 = this.t + delay;
    const f = degree(YO, Math.min(index, 12), 293.66); // D4 root
    // koto: saw through lowpass with quick decay, slight downward bend
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(f * 1.012, t0);
    o.frequency.exponentialRampToValueAtTime(f, t0 + 0.08);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(f * 7, t0);
    lp.frequency.exponentialRampToValueAtTime(f * 1.6, t0 + 0.5);
    lp.Q.value = 1.4;
    const g = c.createGain();
    this.env(g, t0, 0.004, 0.22, 0.85);
    o.connect(lp).connect(g).connect(this.master);
    o.start(t0); o.stop(t0 + 1.0);
    // bell shimmer partials
    [2.0, 3.01, 4.76].forEach((m, i) => {
      const b = c.createOscillator();
      b.type = "sine";
      b.frequency.value = f * m;
      const bg = c.createGain();
      this.env(bg, t0, 0.003, 0.07 / (i + 1), 0.6 + i * 0.25);
      b.connect(bg).connect(this.master!);
      b.start(t0); b.stop(t0 + 1.6);
    });
  }

  /** Warm deep taiko thud. */
  taiko(strength = 1) {
    if (!this.ctx || !this.master) return;
    const c = this.ctx, t0 = this.t;
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(150, t0);
    o.frequency.exponentialRampToValueAtTime(48, t0 + 0.28);
    const g = c.createGain();
    this.env(g, t0, 0.006, 0.85 * strength, 0.55);
    o.connect(g).connect(this.master);
    o.start(t0); o.stop(t0 + 0.8);
    const o2 = c.createOscillator();
    o2.type = "triangle";
    o2.frequency.setValueAtTime(92, t0);
    o2.frequency.exponentialRampToValueAtTime(60, t0 + 0.2);
    const g2 = c.createGain();
    this.env(g2, t0, 0.004, 0.25 * strength, 0.3);
    o2.connect(g2).connect(this.master);
    o2.start(t0); o2.stop(t0 + 0.5);
    const n = this.noiseSrc(t0, 0.15);
    const lp = c.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 900;
    const ng = c.createGain();
    this.env(ng, t0, 0.002, 0.35 * strength, 0.12);
    n.connect(lp).connect(ng).connect(this.master);
  }

  /** Soft wooden hit / enemy struck. */
  hit() {
    if (!this.ctx || !this.master) return;
    const c = this.ctx, t0 = this.t;
    const n = this.noiseSrc(t0, 0.1);
    const bp = c.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 2;
    const g = c.createGain();
    this.env(g, t0, 0.002, 0.3, 0.08);
    n.connect(bp).connect(g).connect(this.master);
  }

  hurt() {
    if (!this.ctx || !this.master) return;
    const c = this.ctx, t0 = this.t;
    const o = c.createOscillator();
    o.type = "triangle";
    o.frequency.setValueAtTime(220, t0);
    o.frequency.exponentialRampToValueAtTime(110, t0 + 0.25);
    const g = c.createGain();
    this.env(g, t0, 0.005, 0.3, 0.3);
    o.connect(g).connect(this.master);
    o.start(t0); o.stop(t0 + 0.4);
    this.taiko(0.5);
  }

  /** Slow rising breath while aiming (bullet time). */
  aim() {
    if (!this.ctx || !this.master) return;
    const c = this.ctx, t0 = this.t;
    const n = this.noiseSrc(t0, 0.6);
    const bp = c.createBiquadFilter();
    bp.type = "bandpass"; bp.Q.value = 3;
    bp.frequency.setValueAtTime(300, t0);
    bp.frequency.exponentialRampToValueAtTime(1100, t0 + 0.5);
    const g = c.createGain();
    this.env(g, t0, 0.25, 0.16, 0.35);
    n.connect(bp).connect(g).connect(this.master);
  }

  click() {
    if (!this.ctx || !this.master) return;
    this.chime(2);
  }

  upgrade() {
    [0, 2, 4].forEach((i, k) => this.chime(i + 3, k * 0.09));
  }

  wave() {
    this.taiko(0.7);
    [0, 1, 2].forEach((i, k) => this.chime(i + 1, 0.12 + k * 0.12));
  }

  victory() {
    this.taiko(1);
    [0, 1, 2, 3, 4, 5, 7].forEach((i, k) => this.chime(i, 0.25 + k * 0.16));
    window.setTimeout(() => this.windChime(), 900);
  }

  defeat() {
    if (!this.ctx || !this.master) return;
    const c = this.ctx, t0 = this.t;
    [4, 2, 0].forEach((i, k) => {
      const o = c.createOscillator();
      o.type = "triangle";
      o.frequency.value = degree(HIRAJOSHI, i, 220);
      const g = c.createGain();
      this.env(g, t0 + k * 0.3, 0.02, 0.18, 0.8);
      o.connect(g).connect(this.master!);
      o.start(t0 + k * 0.3); o.stop(t0 + k * 0.3 + 1);
    });
  }

  /** Soft wind-chime shimmer for Lentera Pustaka. */
  windChime() {
    if (!this.ctx || !this.master) return;
    const c = this.ctx, t0 = this.t;
    for (let k = 0; k < 9; k++) {
      const st = t0 + k * (0.07 + Math.random() * 0.12);
      const f = degree(YO, 5 + Math.floor(Math.random() * 8), 587.33);
      [1, 2.76].forEach((m, i) => {
        const o = c.createOscillator();
        o.type = "sine";
        o.frequency.value = f * m;
        const g = c.createGain();
        this.env(g, st, 0.003, 0.06 / (i + 1), 1.4 + Math.random());
        o.connect(g).connect(this.master!);
        o.start(st); o.stop(st + 3);
      });
    }
  }

  /** Gentle ambient wind + occasional distant chime. */
  startAmbient() {
    if (!this.ctx || !this.master || this.ambientOn) return;
    this.ambientOn = true;
    const c = this.ctx;
    const n = c.createBufferSource();
    n.buffer = this.noise; n.loop = true;
    const lp = c.createBiquadFilter();
    lp.type = "lowpass"; lp.frequency.value = 420;
    const g = c.createGain();
    g.gain.value = 0.07;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.08;
    const lg = c.createGain(); lg.gain.value = 0.035;
    lfo.connect(lg).connect(g.gain);
    n.connect(lp).connect(g).connect(this.master);
    n.start(); lfo.start();
    this.ambientGain = g;
    const tick = () => {
      if (!this.ambientOn) return;
      if (Math.random() < 0.6) this.chime(Math.floor(Math.random() * 5) + 5);
      this.ambTimer = window.setTimeout(tick, 5000 + Math.random() * 6000);
    };
    this.ambTimer = window.setTimeout(tick, 4000);
  }
}

export const sfx = new AudioEngine();
