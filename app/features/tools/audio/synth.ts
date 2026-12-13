// Procedural ambience engine — every sound is synthesized with the Web Audio API (no audio files).
// Client-only: create the engine from a user gesture (browsers block audio before one).

export type LayerSource =
  | "rain"
  | "heavy-rain"
  | "wind"
  | "fire"
  | "stream"
  | "surf"
  | "crowd"
  | "birds"
  | "crickets"
  | "frogs"
  | "drone"
  | "dark-drone"
  | "bells"
  | "chimes"
  | "thunder"
  | "cave-drips"
  | "hum";

export type PadSource =
  | "thunder"
  | "bell"
  | "gong"
  | "horn"
  | "knock"
  | "drum"
  | "whoosh"
  | "sting"
  | "sparkle"
  | "heartbeat"
  | "crow"
  | "coins"
  | "splash"
  | "creak";

export const LAYER_SOURCES: Record<LayerSource, { label: string; icon: string; group: "Weather" | "Water" | "Life" | "Tone" | "Places" }> = {
  rain: { label: "Rain", icon: "cloud-rain", group: "Weather" },
  "heavy-rain": { label: "Downpour", icon: "cloud-rain-wind", group: "Weather" },
  wind: { label: "Wind", icon: "wind", group: "Weather" },
  thunder: { label: "Distant thunder", icon: "cloud-lightning", group: "Weather" },
  stream: { label: "Stream", icon: "waves", group: "Water" },
  surf: { label: "Surf", icon: "waves", group: "Water" },
  "cave-drips": { label: "Cave drips", icon: "droplet", group: "Water" },
  birds: { label: "Birdsong", icon: "bird", group: "Life" },
  crickets: { label: "Crickets", icon: "bug", group: "Life" },
  frogs: { label: "Frogs", icon: "leaf", group: "Life" },
  crowd: { label: "Crowd murmur", icon: "users", group: "Places" },
  fire: { label: "Fire crackle", icon: "flame", group: "Places" },
  bells: { label: "Distant bells", icon: "bell", group: "Places" },
  chimes: { label: "Wind chimes", icon: "sparkles", group: "Places" },
  drone: { label: "Warm drone", icon: "audio-waveform", group: "Tone" },
  "dark-drone": { label: "Dark drone", icon: "moon", group: "Tone" },
  hum: { label: "Low hum", icon: "activity", group: "Tone" },
};

export const PAD_SOURCES: Record<PadSource, { label: string; icon: string }> = {
  thunder: { label: "Thunderclap", icon: "cloud-lightning" },
  bell: { label: "Bell", icon: "bell" },
  gong: { label: "Gong", icon: "disc-3" },
  horn: { label: "War horn", icon: "megaphone" },
  knock: { label: "Knock", icon: "door-closed" },
  drum: { label: "War drum", icon: "drum" },
  whoosh: { label: "Whoosh", icon: "wind" },
  sting: { label: "Sting", icon: "zap" },
  sparkle: { label: "Sparkle", icon: "sparkles" },
  heartbeat: { label: "Heartbeat", icon: "heart-pulse" },
  crow: { label: "Crow call", icon: "bird" },
  coins: { label: "Coins", icon: "coins" },
  splash: { label: "Splash", icon: "droplets" },
  creak: { label: "Creak", icon: "door-open" },
};

export interface LayerHandle {
  setVolume: (v: number) => void;
  stop: (fade?: number) => void;
}

type Stoppable = AudioScheduledSourceNode;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16];

export class AudioEngine {
  ctx: AudioContext;
  master: GainNode;
  reverb: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private static instance: AudioEngine | null = null;

  static get() {
    if (!AudioEngine.instance) AudioEngine.instance = new AudioEngine();
    void AudioEngine.instance.ctx.resume();
    return AudioEngine.instance;
  }

  private constructor() {
    const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
    this.ctx = new Ctx();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(comp).connect(this.ctx.destination);
    // Shared reverb send (generated impulse response).
    const conv = this.ctx.createConvolver();
    conv.buffer = this.impulse(2.8);
    this.reverb = this.ctx.createGain();
    this.reverb.gain.value = 0.35;
    this.reverb.connect(conv).connect(this.master);
  }

  setMasterVolume(v: number) {
    this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), this.ctx.currentTime, 0.05);
  }

  private impulse(seconds: number) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }

  noise(color: "white" | "pink" | "brown") {
    const cached = this.buffers.get(color);
    if (cached) return cached;
    const len = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (color === "white") d[i] = w * 0.5;
      else if (color === "pink") {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      } else {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      }
    }
    this.buffers.set(color, buf);
    return buf;
  }

  // ─── building blocks ────────────────────────────────────────────────────

  private loopNoise(color: "white" | "pink" | "brown", sources: Stoppable[]) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise(color);
    src.loop = true;
    src.start(0, rand(0, 2.5));
    sources.push(src);
    return src;
  }

  private filter(type: BiquadFilterType, freq: number, q = 0.7) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  private gain(v: number) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  private lfo(rate: number, depth: number, target: AudioParam, sources: Stoppable[], type: OscillatorType = "sine") {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = rate;
    const g = this.gain(depth);
    o.connect(g).connect(target);
    o.start();
    sources.push(o);
  }

  /** Short filtered noise burst (drops, crackles, clicks). */
  private burst(out: AudioNode, t: number, opts: { color?: "white" | "pink" | "brown"; type?: BiquadFilterType; freq: number; q?: number; dur: number; peak: number; pan?: number }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise(opts.color ?? "white");
    const f = this.filter(opts.type ?? "bandpass", opts.freq, opts.q ?? 1);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(opts.peak, t + Math.min(0.004, opts.dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    let node: AudioNode = src.connect(f).connect(g);
    if (opts.pan !== undefined) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = opts.pan;
      node = node.connect(p);
    }
    node.connect(out);
    src.start(t, rand(0, 2));
    src.stop(t + opts.dur + 0.05);
  }

  /** Tone with envelope. */
  private tone(out: AudioNode, t: number, opts: { freq: number; to?: number; type?: OscillatorType; dur: number; peak: number; attack?: number; pan?: number }) {
    const o = this.ctx.createOscillator();
    o.type = opts.type ?? "sine";
    o.frequency.setValueAtTime(opts.freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + opts.dur * 0.9);
    const g = this.gain(0);
    const a = opts.attack ?? 0.005;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(opts.peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    let node: AudioNode = o.connect(g);
    if (opts.pan !== undefined) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = opts.pan;
      node = node.connect(p);
    }
    node.connect(out);
    o.start(t);
    o.stop(t + opts.dur + 0.05);
  }

  /** Struck inharmonic partials (bells, gongs, chimes). */
  private strike(out: AudioNode, t: number, f0: number, partials: number[], dur: number, peak: number, pan = 0) {
    partials.forEach((ratio, i) => this.tone(out, t, { freq: f0 * ratio, dur: dur / (1 + i * 0.45), peak: peak / (1 + i * 0.8), attack: 0.003, pan }));
  }

  /** Random event loop; returns a canceller. */
  private every(min: number, max: number, fn: (t: number) => void) {
    let alive = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      if (!alive) return;
      fn(this.ctx.currentTime + 0.05);
      timer = setTimeout(tick, rand(min, max) * 1000);
    };
    timer = setTimeout(tick, rand(0, max) * 1000);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }

  // ─── layers ─────────────────────────────────────────────────────────────

  startLayer(source: LayerSource, volume: number): LayerHandle {
    const ctx = this.ctx;
    const out = this.gain(0);
    out.connect(this.master);
    const sources: Stoppable[] = [];
    const cancels: Array<() => void> = [];
    const wet = (amount: number) => {
      const s = this.gain(amount);
      out.connect(s).connect(this.reverb);
    };

    switch (source) {
      case "rain":
      case "heavy-rain": {
        const heavy = source === "heavy-rain";
        const bed = this.loopNoise("pink", sources);
        bed.connect(this.filter("highpass", heavy ? 300 : 600)).connect(this.filter("lowpass", heavy ? 9000 : 6500)).connect(this.gain(heavy ? 0.9 : 0.45)).connect(out);
        const drops = this.gain(1);
        drops.connect(out);
        cancels.push(
          this.every(heavy ? 0.008 : 0.025, heavy ? 0.03 : 0.09, (t) =>
            this.burst(drops, t, { freq: rand(1800, 6500), q: rand(2, 6), dur: rand(0.01, 0.03), peak: rand(0.05, heavy ? 0.35 : 0.25), pan: rand(-0.9, 0.9) }),
          ),
        );
        break;
      }
      case "wind": {
        const n = this.loopNoise("brown", sources);
        const bp = this.filter("bandpass", 420, 0.8);
        const g = this.gain(0.8);
        n.connect(bp).connect(g).connect(out);
        this.lfo(0.07, 260, bp.frequency, sources);
        this.lfo(0.13, 0.35, g.gain, sources);
        const whistle = this.loopNoise("pink", sources);
        const wf = this.filter("bandpass", 1400, 9);
        const wg = this.gain(0.06);
        whistle.connect(wf).connect(wg).connect(out);
        this.lfo(0.05, 500, wf.frequency, sources);
        this.lfo(0.09, 0.05, wg.gain, sources);
        break;
      }
      case "fire": {
        this.loopNoise("brown", sources).connect(this.filter("lowpass", 180)).connect(this.gain(0.9)).connect(out);
        const hiss = this.gain(0.08);
        this.loopNoise("pink", sources).connect(this.filter("bandpass", 1600, 0.9)).connect(hiss).connect(out);
        this.lfo(0.3, 0.04, hiss.gain, sources);
        cancels.push(
          this.every(0.03, 0.28, (t) => {
            const n = Math.random() < 0.3 ? 3 : 1;
            for (let i = 0; i < n; i++)
              this.burst(out, t + i * rand(0.005, 0.03), { type: "highpass", freq: rand(1200, 4000), dur: rand(0.003, 0.012), peak: rand(0.15, 0.8), pan: rand(-0.5, 0.5) });
          }),
        );
        cancels.push(this.every(1.5, 5, (t) => this.burst(out, t, { freq: rand(300, 700), q: 2, dur: rand(0.04, 0.09), peak: 0.5, color: "pink" })));
        break;
      }
      case "stream": {
        const n = this.loopNoise("white", sources);
        const body = this.loopNoise("pink", sources);
        body.connect(this.filter("lowpass", 700)).connect(this.gain(0.35)).connect(out);
        const bands = [700, 1500, 2900].map((f) => {
          const bp = this.filter("bandpass", f, 4);
          n.connect(bp).connect(this.gain(0.5)).connect(out);
          return { bp, base: f };
        });
        cancels.push(this.every(0.08, 0.14, (t) => bands.forEach((b) => b.bp.frequency.setTargetAtTime(b.base * rand(0.7, 1.4), t, 0.04))));
        break;
      }
      case "surf": {
        const deep = this.gain(0.1);
        this.loopNoise("brown", sources).connect(this.filter("lowpass", 900)).connect(deep).connect(out);
        const foam = this.gain(0.02);
        this.loopNoise("white", sources).connect(this.filter("highpass", 2200)).connect(foam).connect(out);
        const wave = (t: number) => {
          const len = rand(5.5, 9);
          deep.gain.cancelScheduledValues(t);
          deep.gain.setTargetAtTime(rand(0.8, 1.2), t, len * 0.18);
          deep.gain.setTargetAtTime(0.12, t + len * 0.4, len * 0.2);
          foam.gain.cancelScheduledValues(t);
          foam.gain.setTargetAtTime(rand(0.1, 0.18), t + len * 0.3, len * 0.1);
          foam.gain.setTargetAtTime(0.01, t + len * 0.5, len * 0.18);
        };
        cancels.push(this.every(6, 9.5, wave));
        break;
      }
      case "crowd": {
        const n = this.loopNoise("pink", sources);
        const formants = [420, 950, 1850, 2600].map((f) => {
          const g = this.gain(0.4);
          n.connect(this.filter("bandpass", f, 5)).connect(g).connect(out);
          return g;
        });
        cancels.push(this.every(0.09, 0.2, (t) => formants.forEach((g) => g.gain.setTargetAtTime(rand(0.1, 0.9), t, 0.06))));
        cancels.push(this.every(1.2, 4.5, (t) => this.tone(out, t, { freq: rand(2400, 4200), dur: rand(0.15, 0.4), peak: rand(0.01, 0.04), pan: rand(-0.8, 0.8) })));
        wet(0.3);
        break;
      }
      case "birds": {
        cancels.push(
          this.every(0.4, 3, (t) => {
            const notes = Math.floor(rand(1, 6));
            const base = rand(2000, 5200);
            const pan = rand(-0.9, 0.9);
            for (let i = 0; i < notes; i++) {
              const start = t + i * rand(0.07, 0.16);
              this.tone(out, start, { freq: base * rand(0.85, 1.2), to: base * rand(0.6, 1.6), dur: rand(0.05, 0.14), peak: rand(0.04, 0.1), pan });
            }
          }),
        );
        wet(0.4);
        break;
      }
      case "crickets": {
        [4300, 4700, 5100].forEach((f, idx) => {
          const pan = [-0.6, 0.1, 0.7][idx];
          const period = rand(0.45, 0.8);
          cancels.push(
            this.every(period, period * 1.05, (t) => {
              for (let i = 0; i < 4; i++) this.tone(out, t + i * 0.028, { freq: f, dur: 0.018, peak: 0.035, attack: 0.002, pan });
            }),
          );
        });
        break;
      }
      case "frogs": {
        cancels.push(
          this.every(0.5, 2.2, (t) => {
            const f = rand(220, 420);
            const bp = this.filter("bandpass", 800, 3);
            const p = this.ctx.createStereoPanner();
            p.pan.value = rand(-0.8, 0.8);
            bp.connect(p).connect(out);
            for (let i = 0; i < Math.floor(rand(2, 4)); i++) this.tone(bp, t + i * 0.05, { freq: f, type: "sawtooth", dur: 0.04, peak: 0.12 });
          }),
        );
        wet(0.25);
        break;
      }
      case "drone":
      case "dark-drone": {
        const dark = source === "dark-drone";
        const root = dark ? 41.2 : 55;
        const lp = this.filter("lowpass", dark ? 380 : 700, 1.2);
        const g = this.gain(dark ? 0.16 : 0.12);
        lp.connect(g).connect(out);
        const ratios = dark ? [1, 1.059, 1.5, 2.003] : [1, 1.5, 2.003, 3.01];
        ratios.forEach((r) => {
          const o = this.ctx.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = root * r;
          o.detune.value = rand(-7, 7);
          o.connect(lp);
          o.start();
          sources.push(o);
        });
        this.lfo(0.045, dark ? 180 : 300, lp.frequency, sources);
        if (dark) this.loopNoise("brown", sources).connect(this.filter("lowpass", 110)).connect(this.gain(0.5)).connect(out);
        wet(0.4);
        break;
      }
      case "hum": {
        const g = this.gain(0.12);
        g.connect(out);
        [55, 110, 165].forEach((f, i) => {
          const o = this.ctx.createOscillator();
          o.frequency.value = f;
          const og = this.gain(0.5 / (i + 1));
          o.connect(og).connect(g);
          o.start();
          sources.push(o);
        });
        this.lfo(0.21, 0.04, g.gain, sources);
        break;
      }
      case "bells": {
        cancels.push(
          this.every(4, 9, (t) => {
            const f0 = 196 * Math.pow(2, pick(PENTA) / 12);
            this.strike(out, t, f0, [1, 2.76, 5.4, 8.93], rand(3.5, 5.5), 0.12, rand(-0.5, 0.5));
          }),
        );
        wet(0.9);
        break;
      }
      case "chimes": {
        cancels.push(
          this.every(0.6, 3, (t) => {
            const n = Math.floor(rand(1, 5));
            for (let i = 0; i < n; i++) {
              const f0 = 1047 * Math.pow(2, pick(PENTA) / 12);
              this.strike(out, t + i * rand(0.08, 0.3), f0, [1, 2.4, 4.1], rand(1.2, 2.2), 0.05, rand(-0.7, 0.7));
            }
          }),
        );
        wet(0.8);
        break;
      }
      case "thunder": {
        cancels.push(this.every(12, 30, (t) => this.thunder(out, t, rand(0.35, 0.7))));
        wet(0.5);
        break;
      }
      case "cave-drips": {
        const delay = this.ctx.createDelay(1);
        delay.delayTime.value = 0.23;
        const fb = this.gain(0.38);
        const echo = this.gain(0.6);
        delay.connect(fb).connect(delay);
        delay.connect(echo).connect(out);
        const dry = this.gain(1);
        dry.connect(out);
        dry.connect(delay);
        cancels.push(this.every(0.5, 2.8, (t) => this.tone(dry, t, { freq: rand(1100, 1900), to: rand(500, 800), dur: rand(0.05, 0.09), peak: rand(0.06, 0.14), pan: rand(-0.8, 0.8) })));
        wet(0.9);
        break;
      }
    }

    const level = (v: number) => Math.pow(Math.max(0, Math.min(1, v)), 2);
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(level(volume), ctx.currentTime + 1.2);
    let stopped = false;
    return {
      setVolume: (v) => !stopped && out.gain.setTargetAtTime(level(v), ctx.currentTime, 0.1),
      stop: (fade = 0.8) => {
        if (stopped) return;
        stopped = true;
        cancels.forEach((c) => c());
        out.gain.cancelScheduledValues(ctx.currentTime);
        out.gain.setTargetAtTime(0, ctx.currentTime, fade / 4);
        setTimeout(() => {
          sources.forEach((s) => {
            try {
              s.stop();
            } catch {
              /* already stopped */
            }
          });
          out.disconnect();
        }, fade * 1000 + 200);
      },
    };
  }

  private thunder(out: AudioNode, t: number, peak: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise("brown");
    const lp = this.filter("lowpass", 900, 0.5);
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 4);
    const g = this.gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.25);
    for (let i = 1; i < 6; i++) g.gain.setTargetAtTime(peak * rand(0.3, 0.9), t + 0.25 + i * rand(0.2, 0.5), 0.1);
    g.gain.setTargetAtTime(0.0001, t + 2.4, 1.2);
    src.connect(lp).connect(g).connect(out);
    src.start(t, rand(0, 2));
    src.stop(t + 7);
  }

  // ─── one-shots ──────────────────────────────────────────────────────────

  playPad(source: PadSource, volume = 0.8) {
    const t = this.ctx.currentTime + 0.02;
    const out = this.gain(Math.pow(Math.max(0, Math.min(1, volume)), 1.5));
    out.connect(this.master);
    const send = this.gain(0.5);
    out.connect(send).connect(this.reverb);
    setTimeout(() => out.disconnect(), 9000);

    switch (source) {
      case "thunder":
        this.burst(out, t, { type: "lowpass", freq: 3000, dur: 0.25, peak: 0.9, color: "white" });
        this.thunder(out, t + 0.05, 1);
        break;
      case "bell":
        this.strike(out, t, 330, [1, 2.76, 5.4, 8.93, 13.3], 5, 0.35);
        break;
      case "gong":
        this.strike(out, t, 82, [1, 1.52, 2.13, 2.8, 3.61, 4.4, 5.9], 7, 0.4);
        this.burst(out, t, { type: "bandpass", freq: 600, q: 0.6, dur: 1.8, peak: 0.08, color: "pink" });
        break;
      case "horn": {
        const lp = this.filter("lowpass", 300, 2);
        lp.frequency.setValueAtTime(300, t);
        lp.frequency.linearRampToValueAtTime(1600, t + 0.7);
        lp.frequency.linearRampToValueAtTime(700, t + 2.4);
        const g = this.gain(0);
        g.gain.linearRampToValueAtTime(0.35, t + 0.6);
        g.gain.setTargetAtTime(0.0001, t + 2.1, 0.3);
        lp.connect(g).connect(out);
        [110, 110.6, 165.2].forEach((f) => {
          const o = this.ctx.createOscillator();
          o.type = "sawtooth";
          o.frequency.setValueAtTime(f * 0.94, t);
          o.frequency.linearRampToValueAtTime(f, t + 0.35);
          o.connect(lp);
          o.start(t);
          o.stop(t + 3.5);
        });
        break;
      }
      case "knock":
        for (let i = 0; i < 3; i++) {
          const k = t + i * 0.19;
          this.tone(out, k, { freq: 150, to: 90, dur: 0.12, peak: 0.6 });
          this.burst(out, k, { type: "lowpass", freq: 1500, dur: 0.05, peak: 0.5 });
        }
        break;
      case "drum":
        for (let i = 0; i < 2; i++) {
          const k = t + i * 0.42;
          this.tone(out, k, { freq: 80, to: 42, dur: 0.8, peak: 0.9 });
          this.burst(out, k, { type: "lowpass", freq: 900, dur: 0.12, peak: 0.5, color: "pink" });
        }
        break;
      case "whoosh": {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noise("white");
        const bp = this.filter("bandpass", 300, 1.5);
        bp.frequency.setValueAtTime(300, t);
        bp.frequency.exponentialRampToValueAtTime(3200, t + 0.6);
        bp.frequency.exponentialRampToValueAtTime(400, t + 1.2);
        const g = this.gain(0);
        g.gain.linearRampToValueAtTime(0.6, t + 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
        const p = this.ctx.createStereoPanner();
        p.pan.setValueAtTime(-0.9, t);
        p.pan.linearRampToValueAtTime(0.9, t + 1.2);
        src.connect(bp).connect(g).connect(p).connect(out);
        src.start(t);
        src.stop(t + 1.4);
        break;
      }
      case "sting": {
        const lp = this.filter("lowpass", 1200, 1);
        const g = this.gain(0);
        g.gain.linearRampToValueAtTime(0.3, t + 1.1);
        g.gain.linearRampToValueAtTime(0, t + 1.25);
        lp.connect(g).connect(out);
        [220, 233.1, 311.1, 329.6].forEach((f) => {
          const o = this.ctx.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = f;
          o.detune.value = rand(-10, 10);
          o.connect(lp);
          o.start(t);
          o.stop(t + 1.3);
        });
        break;
      }
      case "sparkle":
        for (let i = 0; i < 9; i++) this.tone(out, t + i * 0.06, { freq: 880 * Math.pow(2, PENTA[i % PENTA.length] / 12 + Math.floor(i / 8)), dur: 0.9, peak: 0.12, pan: rand(-0.6, 0.6) });
        break;
      case "heartbeat":
        for (let i = 0; i < 3; i++) {
          const k = t + i * 0.9;
          this.tone(out, k, { freq: 60, to: 40, dur: 0.18, peak: 0.9 });
          this.tone(out, k + 0.22, { freq: 55, to: 38, dur: 0.16, peak: 0.6 });
        }
        break;
      case "crow":
        for (let i = 0; i < 2; i++) {
          const k = t + i * 0.45;
          const bp = this.filter("bandpass", 1200, 2);
          bp.connect(out);
          this.tone(bp, k, { freq: 780, to: 560, type: "sawtooth", dur: 0.28, peak: 0.5 });
          this.burst(bp, k, { freq: 1400, q: 3, dur: 0.25, peak: 0.25 });
        }
        break;
      case "coins":
        for (let i = 0; i < 7; i++) this.strike(out, t + rand(0, 0.6), rand(2600, 4200), [1, 1.8, 2.9], rand(0.2, 0.5), 0.08, rand(-0.5, 0.5));
        break;
      case "splash":
        this.burst(out, t, { freq: 900, q: 0.7, dur: 0.7, peak: 0.6, color: "pink" });
        for (let i = 0; i < 10; i++) this.burst(out, t + rand(0.1, 0.9), { freq: rand(1800, 5000), q: 4, dur: 0.03, peak: 0.15, pan: rand(-0.8, 0.8) });
        break;
      case "creak": {
        const bp = this.filter("bandpass", 900, 8);
        const g = this.gain(0);
        g.gain.linearRampToValueAtTime(0.4, t + 0.1);
        g.gain.linearRampToValueAtTime(0.0001, t + 1.3);
        bp.connect(g).connect(out);
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.setValueAtTime(90, t);
        for (let i = 1; i < 12; i++) o.frequency.linearRampToValueAtTime(rand(70, 150), t + i * 0.1);
        o.connect(bp);
        o.start(t);
        o.stop(t + 1.4);
        break;
      }
    }
  }
}
