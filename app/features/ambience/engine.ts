// Throughline Ambience — a tiny procedural audio engine on the Web Audio API.
// No recordings: every station is a recipe of synthesized layers (filtered noise, crackle,
// oscillators, plucked strings, bells…) scheduled with a look-ahead clock.
// SSR-safe: nothing here touches `window` until `ambienceEngine.ensure()` runs inside a user gesture.

export type NoiseColor = "white" | "pink" | "brown";
export type AmbienceMode = "fm" | "am";

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const randInt = (a: number, b: number) => Math.floor(rand(a, b + 1));
export const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p: number) => Math.random() < p;
export const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

// ─── Procedural buffers (cached per context) ────────────────────────────────

const XFADE = 2048;
const caches = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();

function cached(ctx: BaseAudioContext, key: string, make: () => AudioBuffer) {
  let m = caches.get(ctx);
  if (!m) caches.set(ctx, (m = new Map()));
  let b = m.get(key);
  if (!b) m.set(key, (b = make()));
  return b;
}

/** Seamless looping noise: the tail is cross-faded into the head, looping from XFADE. */
function noiseBuffer(ctx: BaseAudioContext, color: NoiseColor, seconds = 9) {
  return cached(ctx, `noise:${color}`, () => {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      if (color === "white") {
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } else if (color === "pink") {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.969 * b2 + w * 0.153852;
          b3 = 0.8665 * b3 + w * 0.3104856;
          b4 = 0.55 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.016898;
          d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
          b6 = w * 0.115926;
        }
      } else {
        let last = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          last = (last + 0.02 * w) / 1.02;
          d[i] = last * 3.5;
        }
      }
      for (let i = 0; i < XFADE; i++) {
        const k = i / XFADE;
        d[len - XFADE + i] = d[len - XFADE + i] * (1 - k) + d[i] * k;
      }
    }
    return buf;
  });
}

/** Sparse clicks with short decays: fire crackle, rain patter, vinyl dust. */
function crackleBuffer(ctx: BaseAudioContext, density: number, decay: [number, number], power: number, seconds = 7) {
  const key = `crackle:${density}:${decay.join(",")}:${power}:${seconds}`;
  return cached(ctx, key, () => {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    const maxDecay = Math.ceil(decay[1] * sr * 6);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      const count = Math.floor(density * seconds);
      for (let e = 0; e < count; e++) {
        const pos = Math.floor(Math.random() * (len - maxDecay - 1));
        const amp = Math.pow(Math.random(), power) * (chance(0.5) ? 1 : -1);
        const tau = rand(decay[0], decay[1]) * sr;
        const n = Math.min(maxDecay, Math.ceil(tau * 6));
        for (let k = 0; k < n; k++) d[pos + k] += amp * Math.exp(-k / tau) * (k === 0 ? 1 : Math.random() * 1.4 - 0.4);
      }
      let peak = 0;
      for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
      if (peak > 0) for (let i = 0; i < len; i++) d[i] /= peak;
    }
    return buf;
  });
}

/** Exponentially decaying stereo noise — a cheap, natural-sounding room/cave impulse. */
function impulseBuffer(ctx: BaseAudioContext, seconds: number, decay: number) {
  return cached(ctx, `ir:${seconds}:${decay}`, () => {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    const pre = Math.floor(sr * 0.012);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < len; i++) {
        const t = (i - pre) / (len - pre);
        lp = lp * 0.55 + (Math.random() * 2 - 1) * 0.45; // darken the tail a little
        d[i] = lp * Math.pow(1 - t, decay);
      }
    }
    return buf;
  });
}

/** Karplus–Strong plucked string. */
function pluckBuffer(ctx: BaseAudioContext, freq: number, bright: number) {
  const f = Math.round(freq);
  return cached(ctx, `ks:${f}:${bright}`, () => {
    const sr = ctx.sampleRate;
    const seconds = 2.4;
    const len = Math.floor(sr * seconds);
    const N = Math.max(2, Math.round(sr / f));
    const ring = new Float32Array(N);
    let prev = 0;
    for (let i = 0; i < N; i++) {
      const w = Math.random() * 2 - 1;
      prev = prev * (1 - bright) + w * bright; // softer excitation = warmer string
      ring[i] = prev;
    }
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    let idx = 0;
    const damp = 0.4985; // averaging + slight loss: low strings ring longer, like the real thing
    for (let i = 0; i < len; i++) {
      const next = (idx + 1) % N;
      const v = ring[idx];
      d[i] = v;
      ring[idx] = damp * (v + ring[next]);
      idx = next;
    }
    const fade = Math.floor(sr * 0.2);
    for (let i = 0; i < fade; i++) d[len - fade + i] *= 1 - i / fade;
    return buf;
  });
}

// ─── Scope: everything one station creates, so it can be torn down cleanly ──

type Task = (horizon: number) => void;

export interface BlipOpts {
  freq: number;
  freqEnd?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  attack?: number;
  pan?: number;
  send?: number;
  vibrato?: [rate: number, depth: number];
  filter?: [type: BiquadFilterType, freq: number, q?: number];
  dest?: AudioNode;
}

export interface BurstOpts {
  color?: NoiseColor;
  dur: number;
  gain?: number;
  attack?: number;
  filter?: [type: BiquadFilterType, freq: number, q?: number];
  filterEnd?: number;
  pan?: number;
  panEnd?: number;
  send?: number;
  dest?: AudioNode;
}

export interface BellOpts {
  freq: number;
  gain?: number;
  decay?: number;
  pan?: number;
  send?: number;
  partials?: readonly (readonly [ratio: number, amp: number])[];
  dest?: AudioNode;
}

export const BELL_PARTIALS = [
  [1, 1],
  [2.01, 0.55],
  [2.76, 0.42],
  [4.07, 0.22],
  [5.43, 0.16],
  [8.93, 0.07],
] as const;
export const GLASS_PARTIALS = [
  [1, 1],
  [2.32, 0.5],
  [4.25, 0.3],
  [6.63, 0.12],
] as const;
export const ANVIL_PARTIALS = [
  [1, 1],
  [2.37, 0.8],
  [3.91, 0.6],
  [5.18, 0.45],
  [7.1, 0.3],
] as const;

export class Scope {
  readonly ctx: BaseAudioContext;
  /** Station output (the engine fades this in/out). */
  readonly out: GainNode;
  private verbIn: GainNode | null = null;
  private sources = new Set<AudioScheduledSourceNode>();
  private tasks: Task[] = [];
  alive = true;

  constructor(ctx: BaseAudioContext, dest: AudioNode, readonly lookahead = 1.2) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.connect(dest);
  }

  get now() {
    return this.ctx.currentTime;
  }

  // ─── nodes ────────────────────────────────────────────────────────────────

  gain(v = 1) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    return g;
  }

  filter(type: BiquadFilterType, freq: number, q = 0.7) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  panner(p: number) {
    const n = this.ctx.createStereoPanner();
    n.pan.value = Math.max(-1, Math.min(1, p));
    return n;
  }

  /** Connects nodes in series; returns the last one. */
  chain(...nodes: AudioNode[]) {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    return nodes[nodes.length - 1];
  }

  /** A sub-bus routed through `nodes` into out (e.g. a lowpass for "heard through a window"). */
  bus(...nodes: AudioNode[]) {
    const input = this.gain(1);
    this.chain(input, ...nodes, this.out);
    return input;
  }

  /** Shared reverb for this station. Call once in the recipe; `send` options then feed it. */
  reverb(seconds = 2.5, decay = 3, level = 0.5) {
    if (this.verbIn) return this.verbIn;
    const conv = this.ctx.createConvolver();
    conv.buffer = impulseBuffer(this.ctx, seconds, decay);
    const input = this.gain(1);
    const wet = this.gain(level);
    this.chain(input, conv, wet, this.out);
    this.verbIn = input;
    return input;
  }

  /** Routes `node` to `dest` (default out) and, if `send` > 0, to the reverb. */
  route(node: AudioNode, send = 0, dest: AudioNode = this.out) {
    node.connect(dest);
    if (send > 0 && this.verbIn) {
      const s = this.gain(send);
      node.connect(s);
      s.connect(this.verbIn);
    }
  }

  noise(color: NoiseColor, rate = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(this.ctx, color);
    src.loop = true;
    src.loopStart = XFADE / this.ctx.sampleRate;
    src.loopEnd = src.buffer.duration;
    src.playbackRate.value = rate;
    src.start(this.now, rand(0.1, src.buffer.duration - 0.5));
    this.sources.add(src);
    return src;
  }

  crackle(density: number, decay: [number, number] = [0.0004, 0.004], power = 3, rate = 1) {
    const src = this.ctx.createBufferSource();
    src.buffer = crackleBuffer(this.ctx, density, decay, power);
    src.loop = true;
    src.playbackRate.value = rate;
    src.start(this.now, rand(0, src.buffer.duration - 0.5));
    this.sources.add(src);
    return src;
  }

  osc(type: OscillatorType, freq: number, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    o.start(this.now);
    this.sources.add(o);
    return o;
  }

  /** Sine (or other) LFO added onto a parameter. */
  lfo(param: AudioParam, rate: number, depth: number, type: OscillatorType = "sine") {
    const o = this.osc(type, rate);
    const g = this.gain(depth);
    o.connect(g);
    g.connect(param);
    return o;
  }

  // ─── scheduling ───────────────────────────────────────────────────────────

  /** Calls fn(t) at randomized intervals, scheduled precisely on the audio clock. */
  every(min: number, max: number, fn: (t: number) => void, firstDelay?: number) {
    let next = this.now + (firstDelay ?? rand(0.05, Math.max(0.1, min)));
    this.tasks.push((horizon) => {
      if (next < this.now) next = this.now + 0.02; // we fell behind (throttled tab) — resync
      while (next < horizon) {
        fn(next);
        next += rand(min, max);
      }
    });
    this.pump();
  }

  /** Random-walks a parameter between min and max. */
  drift(param: AudioParam, min: number, max: number, every: [number, number], smooth: number) {
    this.every(every[0], every[1], (t) => param.setTargetAtTime(rand(min, max), t, smooth), 0.01);
  }

  pump() {
    if (!this.alive) return;
    const horizon = this.now + this.lookahead;
    for (const t of this.tasks) t(horizon);
  }

  // ─── one-shot events ────────────────────────────────────────────────────────

  private envGain(t: number, peak: number, attack: number, dur: number) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setTargetAtTime(0.0001, t + attack, Math.max(0.005, (dur - attack) / 4));
    return g;
  }

  private finish(src: AudioScheduledSourceNode, t: number, nodes: AudioNode[]) {
    src.stop(t);
    src.onended = () => nodes.forEach((n) => n.disconnect());
  }

  blip(t: number, o: BlipOpts) {
    const osc = this.ctx.createOscillator();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(o.freq, t);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t + o.dur);
    const nodes: AudioNode[] = [osc];
    if (o.vibrato) {
      const v = this.ctx.createOscillator();
      v.frequency.value = o.vibrato[0];
      const vg = this.gain(o.vibrato[1]);
      v.connect(vg).connect(osc.frequency);
      v.start(t);
      v.stop(t + o.dur * 1.6 + 0.05);
      nodes.push(v, vg);
    }
    let head: AudioNode = osc;
    if (o.filter) {
      const f = this.filter(o.filter[0], o.filter[1], o.filter[2] ?? 1);
      head.connect(f);
      head = f;
      nodes.push(f);
    }
    const g = this.envGain(t, o.gain ?? 0.1, o.attack ?? 0.005, o.dur);
    head.connect(g);
    nodes.push(g);
    let last: AudioNode = g;
    if (o.pan) {
      const p = this.panner(o.pan);
      g.connect(p);
      last = p;
      nodes.push(p);
    }
    this.route(last, o.send ?? 0, o.dest);
    osc.start(t);
    this.finish(osc, t + o.dur * 1.6 + 0.05, nodes);
  }

  burst(t: number, o: BurstOpts) {
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(this.ctx, o.color ?? "white");
    const nodes: AudioNode[] = [src];
    let head: AudioNode = src;
    if (o.filter) {
      const f = this.filter(o.filter[0], o.filter[1], o.filter[2] ?? 1);
      f.frequency.setValueAtTime(o.filter[1], t);
      if (o.filterEnd) f.frequency.exponentialRampToValueAtTime(o.filterEnd, t + o.dur);
      head.connect(f);
      head = f;
      nodes.push(f);
    }
    const g = this.envGain(t, o.gain ?? 0.1, o.attack ?? 0.002, o.dur);
    head.connect(g);
    nodes.push(g);
    let last: AudioNode = g;
    if (o.pan != null || o.panEnd != null) {
      const p = this.panner(o.pan ?? 0);
      if (o.panEnd != null) {
        p.pan.setValueAtTime(o.pan ?? 0, t);
        p.pan.linearRampToValueAtTime(o.panEnd, t + o.dur);
      }
      g.connect(p);
      last = p;
      nodes.push(p);
    }
    this.route(last, o.send ?? 0, o.dest);
    src.start(t, rand(0.2, 7.5));
    this.finish(src, t + o.dur * 1.6 + 0.05, nodes);
  }

  bell(t: number, o: BellOpts) {
    const decay = o.decay ?? 3;
    const out = this.gain(1);
    let last: AudioNode = out;
    const shared: AudioNode[] = [out];
    if (o.pan) {
      const p = this.panner(o.pan);
      out.connect(p);
      last = p;
      shared.push(p);
    }
    this.route(last, o.send ?? 0, o.dest);
    const partials = o.partials ?? BELL_PARTIALS;
    let remaining = partials.length;
    for (const [ratio, amp] of partials) {
      const f = o.freq * ratio;
      if (f > 16000) {
        remaining--;
        continue;
      }
      const osc = this.ctx.createOscillator();
      osc.frequency.value = f * rand(0.998, 1.002);
      const d = decay / Math.sqrt(ratio);
      const g = this.envGain(t, (o.gain ?? 0.1) * amp, 0.003, d);
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + d * 1.5 + 0.1);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
        if (--remaining <= 0) shared.forEach((n) => n.disconnect());
      };
    }
  }

  pluck(t: number, o: { freq: number; gain?: number; pan?: number; send?: number; cutoff?: number; bright?: number; dest?: AudioNode }) {
    const src = this.ctx.createBufferSource();
    src.buffer = pluckBuffer(this.ctx, o.freq, o.bright ?? 0.6);
    const f = this.filter("lowpass", o.cutoff ?? 3200, 0.5);
    const g = this.gain(o.gain ?? 0.2);
    const nodes: AudioNode[] = [src, f, g];
    src.connect(f).connect(g);
    let last: AudioNode = g;
    if (o.pan) {
      const p = this.panner(o.pan);
      g.connect(p);
      last = p;
      nodes.push(p);
    }
    this.route(last, o.send ?? 0, o.dest);
    src.start(t);
    this.finish(src, t + src.buffer.duration, nodes);
  }

  /** A sustained note with an attack/release envelope (pads, organ). */
  tone(t: number, o: { freq: number; dur: number; gain?: number; type?: OscillatorType; attack?: number; release?: number; detune?: number; dest?: AudioNode; send?: number; pan?: number }) {
    const attack = o.attack ?? 1.5;
    const release = o.release ?? 2.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(o.gain ?? 0.05, t + attack);
    g.gain.setValueAtTime(o.gain ?? 0.05, t + Math.max(attack, o.dur));
    g.gain.setTargetAtTime(0.0001, t + Math.max(attack, o.dur), release / 4);
    const end = t + Math.max(attack, o.dur) + release + 0.2;
    const nodes: AudioNode[] = [g];
    const oscs = [-(o.detune ?? 5), o.detune ?? 5].map((dt) => {
      const osc = this.ctx.createOscillator();
      osc.type = o.type ?? "triangle";
      osc.frequency.value = o.freq;
      osc.detune.value = dt;
      osc.connect(g);
      osc.start(t);
      osc.stop(end);
      nodes.push(osc);
      return osc;
    });
    let last: AudioNode = g;
    if (o.pan) {
      const p = this.panner(o.pan);
      g.connect(p);
      last = p;
      nodes.push(p);
    }
    this.route(last, o.send ?? 0, o.dest);
    oscs[0].onended = () => nodes.forEach((n) => n.disconnect());
  }

  dispose() {
    this.alive = false;
    this.tasks = [];
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* already stopped */
      }
      s.disconnect();
    }
    this.sources.clear();
    this.out.disconnect();
  }
}

// ─── Stations ────────────────────────────────────────────────────────────────

export interface StationRecipe {
  id: string;
  /** Loudness trim so stations sit at a similar level. */
  level?: number;
  build: (s: Scope) => void;
}

/** Builds a station into `dest`. Also usable with an OfflineAudioContext (pass a long lookahead). */
export function buildStation(ctx: BaseAudioContext, dest: AudioNode, recipe: StationRecipe, lookahead = 1.2) {
  const s = new Scope(ctx, dest, lookahead);
  recipe.build(s);
  s.pump();
  return s;
}

// ─── The engine singleton ───────────────────────────────────────────────────

class AmbienceEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private bus!: GainNode;
  private fm!: GainNode;
  private am!: GainNode;
  private amNoise!: GainNode;
  private amFade!: GainNode;
  private current: { id: string; scope: Scope } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private suspendTimer: ReturnType<typeof setTimeout> | null = null;
  private volume = 0.7;
  private mode: AmbienceMode = "fm";

  get supported() {
    return typeof window !== "undefined" && ("AudioContext" in window || "webkitAudioContext" in window);
  }

  /** Must be called from a user gesture the first time (autoplay policy). */
  ensure() {
    if (!this.supported) return null;
    if (!this.ctx) {
      const Ctor: typeof AudioContext = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor({ latencyHint: "playback" });
      this.ctx = ctx;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 3;
      comp.attack.value = 0.01;
      comp.release.value = 0.4;

      this.master = ctx.createGain();
      this.master.gain.value = this.curve(this.volume);
      this.master.connect(comp).connect(ctx.destination);

      this.bus = ctx.createGain();
      this.fm = ctx.createGain();
      this.am = ctx.createGain();
      this.bus.connect(this.fm).connect(this.master);

      // AM: band-limited, gently saturated, with hiss, dust and a slow signal drift.
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 320;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2600;
      lp.Q.value = 1.1;
      const peak = ctx.createBiquadFilter();
      peak.type = "peaking";
      peak.frequency.value = 1200;
      peak.gain.value = 4;
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) {
        const x = (i / (curve.length - 1)) * 2 - 1;
        curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2);
      }
      shaper.curve = curve;
      this.amFade = ctx.createGain();
      this.bus.connect(hp).connect(lp).connect(peak).connect(shaper).connect(this.amFade).connect(this.am).connect(this.master);
      this.am.gain.value = 0;
      this.fm.gain.value = 1;

      this.amNoise = ctx.createGain();
      this.amNoise.gain.value = 0;
      this.amNoise.connect(this.am);
      const scope = new Scope(ctx, this.amNoise);
      const hiss = scope.noise("white");
      const hissBp = scope.filter("bandpass", 3000, 0.6);
      const hissG = scope.gain(0.028);
      scope.chain(hiss, hissBp, hissG, scope.out);
      const dust = scope.crackle(7, [0.0002, 0.0015], 3);
      const dustHp = scope.filter("highpass", 900);
      const dustG = scope.gain(0.12);
      scope.chain(dust, dustHp, dustG, scope.out);
      scope.lfo(this.amFade.gain, 0.09, 0.12);
      scope.lfo(this.amFade.gain, 0.23, 0.06);

      this.timer = setInterval(() => this.current?.scope.pump(), 150);
      this.applyMode(true);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  private curve(v: number) {
    return Math.pow(Math.max(0, Math.min(1, v)), 1.6) * 1.6;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.master.gain.setTargetAtTime(this.curve(v), this.ctx.currentTime, 0.05);
  }

  setMode(m: AmbienceMode) {
    const changed = m !== this.mode;
    this.mode = m;
    if (this.ctx && changed) {
      this.applyMode(false);
      if (this.current) this.tuneStatic(0.35);
    }
  }

  private applyMode(instant: boolean) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const tc = instant ? 0.001 : 0.08;
    this.fm.gain.setTargetAtTime(this.mode === "fm" ? 1 : 0, t, tc);
    this.am.gain.setTargetAtTime(this.mode === "am" ? 1.25 : 0, t, tc);
    this.amNoise.gain.setTargetAtTime(this.current ? 1 : 0, t, tc);
  }

  /** A short burst of between-stations static. */
  private tuneStatic(dur: number) {
    if (!this.ctx) return;
    const s = new Scope(this.ctx, this.bus);
    const t = this.ctx.currentTime + 0.01;
    s.burst(t, { color: "white", dur, gain: 0.05, attack: 0.02, filter: ["bandpass", 600, 2.5], filterEnd: 3800 });
    s.blip(t + 0.02, { freq: 1900, freqEnd: 700, dur: dur * 0.8, type: "sine", gain: 0.012 });
    setTimeout(() => s.dispose(), (dur + 0.6) * 1000);
  }

  play(recipe: StationRecipe) {
    const ctx = this.ensure();
    if (!ctx) return false;
    if (this.suspendTimer) clearTimeout(this.suspendTimer);
    if (this.current?.id === recipe.id) return true;
    this.fadeOutCurrent();
    this.tuneStatic(0.45);
    const scope = buildStation(ctx, this.bus, recipe);
    const t = ctx.currentTime;
    scope.out.gain.setValueAtTime(0.0001, t);
    scope.out.gain.setTargetAtTime(recipe.level ?? 1, t + 0.25, 0.7);
    this.current = { id: recipe.id, scope };
    this.applyMode(false);
    return true;
  }

  stop() {
    this.fadeOutCurrent();
    this.current = null;
    this.applyMode(false);
    if (this.suspendTimer) clearTimeout(this.suspendTimer);
    this.suspendTimer = setTimeout(() => {
      if (!this.current && this.ctx?.state === "running") void this.ctx.suspend();
    }, 4000);
  }

  private fadeOutCurrent() {
    const old = this.current;
    if (!old || !this.ctx) return;
    const t = this.ctx.currentTime;
    old.scope.out.gain.cancelScheduledValues(t);
    old.scope.out.gain.setValueAtTime(old.scope.out.gain.value, t);
    old.scope.out.gain.setTargetAtTime(0.0001, t, 0.6);
    old.scope.alive = false;
    setTimeout(() => old.scope.dispose(), 3200);
  }
}

export const ambienceEngine = new AmbienceEngine();
