// Reusable sound layers. Each takes a station Scope and wires itself into s.out (or `dest`).
import { ANVIL_PARTIALS, BELL_PARTIALS, GLASS_PARTIALS, type Scope, chance, mtof, pick, rand, randInt } from "./engine";

type Dest = { dest?: AudioNode };

// ─── Weather & water ────────────────────────────────────────────────────────

export function rain(s: Scope, { gain = 0.5, bright = 1, patter = 1, dest = s.out }: { gain?: number; bright?: number; patter?: number } & Dest = {}) {
  const body = s.chain(s.noise("pink"), s.filter("highpass", 450 * bright), s.filter("lowpass", 6500 * bright, 0.4), s.gain(gain * 0.9));
  body.connect(dest);
  s.drift((body as GainNode).gain, gain * 0.7, gain * 1.0, [2, 6], 1.6);
  const tick = s.chain(s.crackle(1400, [0.00015, 0.0009], 4), s.filter("highpass", 2400 * bright), s.gain(gain * 0.5 * patter));
  tick.connect(dest);
  const tick2 = s.chain(s.crackle(260, [0.0004, 0.002], 3, 0.8), s.filter("bandpass", 1600 * bright, 0.7), s.gain(gain * 0.35 * patter));
  tick2.connect(dest);
}

export function wind(
  s: Scope,
  { gain = 0.4, low = 250, high = 900, q = 1.2, howl = 0, dest = s.out }: { gain?: number; low?: number; high?: number; q?: number; howl?: number } & Dest = {},
) {
  const bp = s.filter("bandpass", (low + high) / 2, q);
  const g = s.gain(gain * 2.2);
  s.chain(s.noise("pink"), bp, g, dest);
  s.drift(bp.frequency, low, high, [2, 5], 1.8);
  s.drift(g.gain, gain * 0.9, gain * 2.6, [1.5, 4], 1.3);
  if (howl > 0) {
    const bp2 = s.filter("bandpass", 500, 16);
    const g2 = s.gain(0);
    s.chain(s.noise("white"), bp2, g2, dest);
    s.drift(bp2.frequency, 320, 760, [1.8, 4.5], 1.4);
    s.drift(g2.gain, 0, howl * 3.5, [2, 5], 1.6);
  }
}

export function waves(s: Scope, { gain = 0.6, period = [7, 12] as [number, number], bright = 1, dest = s.out }: { gain?: number; period?: [number, number]; bright?: number } & Dest = {}) {
  // steady wash
  s.chain(s.noise("brown"), s.filter("lowpass", 380), s.gain(gain * 0.35), dest);
  // swell + crash
  const lp = s.filter("lowpass", 500, 0.5);
  const g = s.gain(0.0001);
  s.chain(s.noise("brown"), lp, g, dest);
  const hp = s.filter("highpass", 1600 * bright, 0.5);
  const fg = s.gain(0.0001);
  s.chain(s.noise("pink"), hp, fg, dest);
  s.every(period[0], period[1], (t) => {
    const peak = gain * rand(0.7, 1.15);
    const rise = rand(2, 3.4);
    const fall = rand(3.5, 6);
    g.gain.setTargetAtTime(peak, t, rise / 3);
    g.gain.setTargetAtTime(peak * 0.08, t + rise, fall / 3);
    lp.frequency.setTargetAtTime(1500 * bright, t, rise / 3);
    lp.frequency.setTargetAtTime(420, t + rise, fall / 3);
    fg.gain.setTargetAtTime(peak * 0.45, t + rise * 0.85, 0.35);
    fg.gain.setTargetAtTime(0.0001, t + rise + 0.6, fall / 4);
  }, 0.3);
}

export function lapping(s: Scope, { gain = 0.2, dest = s.out }: { gain?: number } & Dest = {}) {
  s.every(0.6, 1.8, (t) =>
    s.burst(t, { color: "pink", dur: rand(0.25, 0.6), gain: gain * rand(0.5, 1), attack: rand(0.04, 0.12), filter: ["bandpass", rand(350, 900), 1.2], filterEnd: rand(250, 500), pan: rand(-0.6, 0.6), dest }),
  );
}

export function river(s: Scope, { gain = 0.4, freq = 700, dest = s.out }: { gain?: number; freq?: number } & Dest = {}) {
  const bp = s.filter("bandpass", freq, 0.8);
  const g = s.gain(gain * 2);
  s.chain(s.noise("pink"), bp, g, dest);
  s.drift(bp.frequency, freq * 0.7, freq * 1.35, [0.3, 1], 0.4);
  const bp2 = s.filter("bandpass", 2600, 2);
  const g2 = s.gain(gain * 0.4);
  s.chain(s.noise("white"), bp2, g2, dest);
  s.drift(g2.gain, gain * 0.1, gain * 0.7, [0.05, 0.2], 0.04);
  bubbles(s, { gain: gain * 0.18, rate: [0.05, 0.4], dest });
}

export function bubbles(s: Scope, { gain = 0.08, rate = [0.1, 0.6] as [number, number], low = 400, high = 1400, dest = s.out }: { gain?: number; rate?: [number, number]; low?: number; high?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const f = rand(low, high);
    s.blip(t, { freq: f, freqEnd: f * rand(1.4, 2.2), dur: rand(0.025, 0.07), gain: gain * rand(0.3, 1), attack: 0.002, pan: rand(-0.7, 0.7), dest });
  });
}

export function drips(s: Scope, { gain = 0.12, rate = [0.8, 3] as [number, number], send = 0.6, low = 900, high = 2400, dest = s.out }: { gain?: number; rate?: [number, number]; send?: number; low?: number; high?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const f = rand(low, high);
    s.blip(t, { freq: f, freqEnd: f * rand(1.5, 2.4), dur: rand(0.04, 0.09), gain: gain * rand(0.4, 1), attack: 0.001, pan: rand(-0.8, 0.8), send, dest });
  });
}

export function fountain(s: Scope, { gain = 0.3, dest = s.out }: { gain?: number } & Dest = {}) {
  const g = s.gain(gain * 1.3);
  s.chain(s.noise("pink"), s.filter("bandpass", 1900, 0.6), g, dest);
  s.drift(g.gain, gain * 1, gain * 1.5, [0.2, 0.8], 0.15);
  s.chain(s.noise("white"), s.filter("highpass", 5000), s.gain(gain * 0.06), dest);
  s.chain(s.crackle(420, [0.0003, 0.002], 3), s.filter("bandpass", 2400, 0.8), s.gain(gain * 0.4), dest);
  bubbles(s, { gain: gain * 0.15, rate: [0.08, 0.35], low: 700, high: 2000, dest });
}

export function thunder(s: Scope, { gain = 0.8, rate = [14, 32] as [number, number], dest = s.out }: { gain?: number; rate?: [number, number] } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const close = chance(0.35);
    const dur = rand(4, 9);
    const peak = gain * (close ? rand(0.8, 1) : rand(0.35, 0.65));
    if (close) s.burst(t, { color: "white", dur: 0.5, gain: peak * 0.25, attack: 0.004, filter: ["highpass", 2400, 0.5], filterEnd: 500, pan: rand(-0.5, 0.5), dest });
    s.burst(t + (close ? 0.05 : rand(0.2, 0.8)), {
      color: "brown",
      dur,
      gain: peak * 2.2,
      attack: close ? 0.08 : rand(0.4, 1.2),
      filter: ["lowpass", close ? 700 : 350, 0.6],
      filterEnd: 70,
      pan: rand(-0.4, 0.4),
      dest,
    });
    // rolling after-rumbles
    const rolls = randInt(1, 3);
    for (let i = 0; i < rolls; i++)
      s.burst(t + rand(1, dur * 0.6), { color: "brown", dur: rand(2, 4), gain: peak * rand(0.8, 1.4), attack: rand(0.2, 0.6), filter: ["lowpass", 260, 0.7], filterEnd: 60, pan: rand(-0.7, 0.7), dest });
  }, rand(3, 8));
}

// ─── Fire & forge ───────────────────────────────────────────────────────────

export function fire(s: Scope, { gain = 0.5, roar = 0.5, crackle = 1, dest = s.out }: { gain?: number; roar?: number; crackle?: number } & Dest = {}) {
  const lp = s.filter("lowpass", 320, 0.6);
  const rg = s.gain(gain * roar * 1.6);
  s.chain(s.noise("brown"), lp, rg, dest);
  s.drift(lp.frequency, 180, 520, [0.15, 0.6], 0.12);
  s.drift(rg.gain, gain * roar * 1.0, gain * roar * 2.0, [0.1, 0.5], 0.1);
  s.chain(s.crackle(22, [0.0006, 0.005], 2.6), s.filter("highpass", 700), s.gain(gain * 0.55 * crackle), dest);
  s.chain(s.crackle(9, [0.001, 0.008], 2, 0.72), s.filter("bandpass", 1300, 0.8), s.gain(gain * 0.5 * crackle), dest);
  const hg = s.gain(gain * 0.05);
  s.chain(s.noise("pink"), s.filter("highpass", 3200), hg, dest);
  s.drift(hg.gain, gain * 0.01, gain * 0.07, [0.2, 1], 0.2);
  s.every(1.5, 6, (t) => s.burst(t, { color: "white", dur: rand(0.01, 0.03), gain: gain * crackle * rand(0.3, 0.8), filter: ["bandpass", rand(1400, 3200), 1.5], pan: rand(-0.5, 0.5), dest }));
}

export function bellows(s: Scope, { gain = 0.3, rate = [4, 7] as [number, number], dest = s.out }: { gain?: number; rate?: [number, number] } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => s.burst(t, { color: "pink", dur: rand(1.3, 1.9), gain, attack: 0.7, filter: ["lowpass", 500, 0.7], filterEnd: 900, dest }));
}

export function hammer(s: Scope, { gain = 0.25, rate = [3, 6] as [number, number], send = 0.3, freq = 880, far = false, dest = s.out }: { gain?: number; rate?: [number, number]; send?: number; freq?: number; far?: boolean } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const n = randInt(2, 5);
    const gap = rand(0.42, 0.6);
    const pan = rand(-0.3, 0.3);
    for (let i = 0; i < n; i++) {
      const tt = t + i * gap + rand(-0.02, 0.02);
      const hit = gain * (i === n - 1 ? 1 : rand(0.6, 0.9));
      s.bell(tt, { freq: freq * rand(0.98, 1.02), gain: hit * (far ? 0.4 : 0.6), decay: far ? 0.7 : 1.3, partials: ANVIL_PARTIALS, pan, send, dest });
      if (!far) {
        s.burst(tt, { color: "white", dur: 0.015, gain: hit * 0.6, filter: ["bandpass", 3200, 1.2], pan, dest });
        s.blip(tt, { freq: 110, freqEnd: 70, dur: 0.09, gain: hit * 0.5, pan, dest });
      }
    }
  });
}

export function steam(s: Scope, { gain = 0.08, rate = [8, 20] as [number, number], dest = s.out }: { gain?: number; rate?: [number, number] } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => s.burst(t, { color: "white", dur: rand(1, 2.2), gain, attack: 0.05, filter: ["highpass", 2600, 0.7], filterEnd: 4200, pan: rand(-0.6, 0.6), dest }), rand(2, 6));
}

// ─── Creatures ───────────────────────────────────────────────────────────────

export function birds(
  s: Scope,
  { gain = 0.1, rate = [1.5, 5] as [number, number], low = 2200, high = 4400, send = 0.2, dest = s.out }: { gain?: number; rate?: [number, number]; low?: number; high?: number; send?: number } & Dest = {},
) {
  s.every(rate[0], rate[1], (t) => {
    const kind = pick(["warble", "whistle", "trill", "call"] as const);
    const pan = rand(-0.85, 0.85);
    const base = rand(low, high);
    const g = gain * rand(0.4, 1);
    let tt = t;
    if (kind === "trill") {
      const n = randInt(6, 14);
      for (let i = 0; i < n; i++) {
        s.blip(tt, { freq: base, freqEnd: base * 1.15, dur: 0.035, gain: g * 0.8, attack: 0.004, pan, send, dest });
        tt += 0.05;
      }
    } else if (kind === "whistle") {
      s.blip(tt, { freq: base * 0.7, freqEnd: base, dur: rand(0.25, 0.45), gain: g, attack: 0.04, pan, send, vibrato: [rand(5, 9), base * 0.02], dest });
      if (chance(0.6)) s.blip(tt + rand(0.4, 0.6), { freq: base, freqEnd: base * 0.75, dur: rand(0.2, 0.35), gain: g * 0.9, attack: 0.03, pan, send, dest });
    } else if (kind === "call") {
      const n = randInt(2, 3);
      for (let i = 0; i < n; i++) {
        s.blip(tt, { freq: base * 1.1, freqEnd: base * 0.8, dur: 0.11, gain: g, attack: 0.01, pan, send, dest });
        tt += rand(0.16, 0.24);
      }
    } else {
      const n = randInt(3, 7);
      for (let i = 0; i < n; i++) {
        const f0 = base * rand(0.8, 1.25);
        const dur = rand(0.04, 0.13);
        s.blip(tt, { freq: f0, freqEnd: f0 * rand(0.7, 1.45), dur, gain: g * rand(0.6, 1), attack: 0.006, pan, send, dest });
        tt += dur + rand(0.02, 0.1);
      }
    }
  });
}

export function crickets(s: Scope, { count = 3, gain = 0.05, dest = s.out }: { count?: number; gain?: number } & Dest = {}) {
  for (let c = 0; c < count; c++) {
    const freq = rand(3900, 5200);
    const pan = rand(-0.9, 0.9);
    const period = rand(0.55, 1.1);
    const pulses = randInt(2, 4);
    const g = gain * rand(0.5, 1);
    s.every(period * 0.95, period * 1.05, (t) => {
      if (chance(0.08)) return; // brief pauses
      for (let i = 0; i < pulses; i++) s.blip(t + i * 0.042, { freq, freqEnd: freq * 0.985, dur: 0.022, gain: g, attack: 0.003, pan, dest });
    });
  }
}

export function owl(s: Scope, { gain = 0.08, rate = [14, 30] as [number, number], send = 0.5, dest = s.out }: { gain?: number; rate?: [number, number]; send?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const f = rand(360, 420);
    const pan = rand(-0.8, 0.8);
    s.blip(t, { freq: f, freqEnd: f * 0.9, dur: 0.45, gain, attack: 0.09, pan, send, dest });
    s.blip(t + 0.8, { freq: f * 1.02, freqEnd: f * 0.92, dur: 0.22, gain: gain * 0.8, attack: 0.05, pan, send, dest });
    s.blip(t + 1.1, { freq: f, freqEnd: f * 0.88, dur: 0.5, gain: gain * 0.9, attack: 0.08, pan, send, dest });
  }, rand(4, 9));
}

export function frogs(s: Scope, { gain = 0.08, rate = [1.5, 5] as [number, number], send = 0.2, dest = s.out }: { gain?: number; rate?: [number, number]; send?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const f = rand(110, 230);
    const pan = rand(-0.8, 0.8);
    const n = randInt(1, 3);
    for (let k = 0; k < n; k++) {
      const pulses = randInt(4, 8);
      for (let i = 0; i < pulses; i++)
        s.blip(t + k * 0.45 + i * 0.035, { freq: f, freqEnd: f * 0.93, dur: 0.028, type: "sawtooth", gain: gain * rand(0.6, 1), attack: 0.004, filter: ["bandpass", f * 4, 3], pan, send, dest });
    }
  });
}

export function gulls(s: Scope, { gain = 0.05, rate = [5, 14] as [number, number], send = 0.4, dest = s.out }: { gain?: number; rate?: [number, number]; send?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const n = randInt(2, 4);
    const pan = rand(-0.9, 0.9);
    let f = rand(950, 1300);
    for (let i = 0; i < n; i++) {
      s.blip(t + i * rand(0.3, 0.42), { freq: f, freqEnd: f * 0.62, dur: rand(0.22, 0.32), type: "sawtooth", gain: gain * rand(0.6, 1), attack: 0.03, vibrato: [rand(10, 16), 18], filter: ["bandpass", 1500, 1.4], pan, send, dest });
      f *= rand(0.92, 1.02);
    }
  }, rand(2, 5));
}

export function insects(s: Scope, { gain = 0.05, freq = 6200, rate = 38, dest = s.out }: { gain?: number; freq?: number; rate?: number } & Dest = {}) {
  const bp = s.filter("bandpass", freq, 9);
  const am = s.gain(0);
  const g = s.gain(0);
  s.chain(s.noise("white"), bp, am, g, dest);
  s.lfo(am.gain, rate, 1, "square");
  s.drift(g.gain, 0, gain * 6, [3, 8], 2.2);
}

// ─── People & places ─────────────────────────────────────────────────────────

export function murmur(s: Scope, { voices = 4, gain = 0.3, send = 0.3, dest = s.out }: { voices?: number; gain?: number; send?: number } & Dest = {}) {
  const lp = s.filter("lowpass", 2200, 0.5);
  const master = s.gain(gain * 2.4);
  s.chain(lp, master);
  s.route(master, send, dest);
  for (let v = 0; v < voices; v++) {
    const src = s.noise("pink");
    const f1 = s.filter("bandpass", rand(320, 560), 2.5);
    const f2 = s.filter("bandpass", rand(950, 1700), 4);
    const vg = s.gain(0);
    const pan = s.panner(rand(-0.8, 0.8));
    src.connect(f1).connect(vg);
    src.connect(f2).connect(vg);
    vg.connect(pan).connect(lp);
    const lvl = rand(0.5, 1) / Math.sqrt(voices);
    s.every(0.09, 0.24, (t) => vg.gain.setTargetAtTime(chance(0.22) ? 0 : rand(0.35, 1) * lvl, t, 0.035));
    s.drift(f1.frequency, 300, 620, [0.12, 0.3], 0.05);
    s.drift(f2.frequency, 900, 1900, [0.1, 0.25], 0.04);
  }
}

export function clinks(s: Scope, { gain = 0.05, rate = [4, 11] as [number, number], send = 0.3, dest = s.out }: { gain?: number; rate?: [number, number]; send?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const n = randInt(1, 2);
    const pan = rand(-0.7, 0.7);
    for (let i = 0; i < n; i++) s.bell(t + i * rand(0.08, 0.2), { freq: rand(1500, 2600), gain: gain * rand(0.5, 1), decay: 0.5, partials: GLASS_PARTIALS, pan, send, dest });
  });
}

export function coins(s: Scope, { gain = 0.03, rate = [5, 12] as [number, number], dest = s.out }: { gain?: number; rate?: [number, number] } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const n = randInt(2, 6);
    const pan = rand(-0.7, 0.7);
    for (let i = 0; i < n; i++) s.bell(t + i * rand(0.04, 0.12), { freq: rand(3200, 5200), gain: gain * rand(0.4, 1), decay: 0.25, partials: GLASS_PARTIALS, pan, dest });
  });
}

export function hooves(s: Scope, { gain = 0.1, rate = [9, 22] as [number, number], padded = false, send = 0.2, dest = s.out }: { gain?: number; rate?: [number, number]; padded?: boolean; send?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const steps = randInt(8, 18);
    const pan0 = rand(-0.9, -0.2) * (chance(0.5) ? 1 : -1);
    const beat = padded ? rand(0.55, 0.7) : rand(0.26, 0.34);
    for (let i = 0; i < steps; i++) {
      const tt = t + i * beat + (i % 2 ? beat * 0.12 : 0);
      const env = Math.sin((i / (steps - 1)) * Math.PI) * 0.8 + 0.2;
      const pan = pan0 + ((-pan0 * 2) * i) / steps;
      if (padded) s.burst(tt, { color: "brown", dur: 0.12, gain: gain * env * 2, attack: 0.02, filter: ["lowpass", 260, 0.8], pan, dest });
      else s.burst(tt, { color: "white", dur: 0.035, gain: gain * env, filter: ["bandpass", i % 2 ? 1100 : 850, 2.5], pan, send, dest });
    }
  });
}

export function footsteps(s: Scope, { gain = 0.06, rate = [8, 18] as [number, number], send = 0.6, dest = s.out }: { gain?: number; rate?: [number, number]; send?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const steps = randInt(5, 12);
    const beat = rand(0.55, 0.7);
    const pan0 = rand(-0.6, 0.6);
    for (let i = 0; i < steps; i++) s.burst(t + i * beat, { color: "pink", dur: 0.06, gain: gain * rand(0.7, 1), filter: ["bandpass", rand(500, 700), 1.8], pan: pan0 + i * 0.03, send, dest });
  });
}

export function creaks(s: Scope, { gain = 0.05, rate = [4, 10] as [number, number], freq = 700, send = 0.2, dest = s.out }: { gain?: number; rate?: [number, number]; freq?: number; send?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const f = rand(35, 70);
    s.blip(t, { freq: f, freqEnd: f * rand(0.6, 1.6), dur: rand(0.4, 1.1), type: "sawtooth", gain, attack: rand(0.1, 0.3), filter: ["bandpass", freq * rand(0.8, 1.3), 7], pan: rand(-0.7, 0.7), send, dest });
  });
}

export function pageTurn(s: Scope, { gain = 0.06, rate = [18, 45] as [number, number], dest = s.out }: { gain?: number; rate?: [number, number] } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => s.burst(t, { color: "pink", dur: rand(0.5, 0.8), gain, attack: 0.15, filter: ["bandpass", 1200, 0.9], filterEnd: 3600, pan: rand(-0.3, 0.3), dest }), rand(4, 10));
}

export function typing(s: Scope, { gain = 0.05, rate = [3, 9] as [number, number], dest = s.out }: { gain?: number; rate?: [number, number] } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const keys = randInt(8, 36);
    let tt = t;
    for (let i = 0; i < keys; i++) {
      const space = chance(0.16);
      s.burst(tt, { color: "white", dur: 0.022, gain: gain * rand(0.6, 1), filter: ["bandpass", space ? 1400 : rand(2200, 3600), 2.5], pan: rand(-0.15, 0.15), dest });
      s.blip(tt, { freq: space ? 120 : 170, dur: 0.03, gain: gain * 0.6, dest });
      tt += rand(0.07, 0.19) + (chance(0.06) ? rand(0.3, 0.7) : 0);
    }
  });
}

// ─── Mechanisms ─────────────────────────────────────────────────────────────

export function ticks(s: Scope, { bpm = 60, gain = 0.05, freq = 2600, pan = 0, send = 0.1, dest = s.out }: { bpm?: number; gain?: number; freq?: number; pan?: number; send?: number } & Dest = {}) {
  let tock = false;
  const beat = 60 / bpm;
  s.every(beat, beat, (t) => {
    tock = !tock;
    s.burst(t, { color: "white", dur: 0.012, gain, filter: ["bandpass", tock ? freq * 0.72 : freq, 6], pan, send, dest });
  });
}

export function whirr(s: Scope, { gain = 0.03, freq = 90, dest = s.out }: { gain?: number; freq?: number } & Dest = {}) {
  const g = s.gain(gain);
  const trem = s.gain(0.6);
  s.chain(s.osc("sawtooth", freq), s.filter("bandpass", 1200, 3), trem, g, dest);
  s.lfo(trem.gain, 11, 0.4);
  s.drift(g.gain, gain * 0.2, gain, [3, 7], 1.2);
}

export function hum(s: Scope, { gain = 0.03, freq = 60, flicker = false, dest = s.out }: { gain?: number; freq?: number; flicker?: boolean } & Dest = {}) {
  const g = s.gain(gain);
  s.chain(s.osc("sawtooth", freq), s.filter("lowpass", 420, 0.8), g, dest);
  s.chain(s.osc("square", freq * 2), s.filter("bandpass", 2400, 4), s.gain(gain * 0.25), g);
  if (flicker)
    s.every(3, 11, (t) => {
      const n = randInt(2, 6);
      for (let i = 0; i < n; i++) {
        g.gain.setValueAtTime(gain * 0.2, t + i * 0.07);
        g.gain.setValueAtTime(gain * 1.3, t + i * 0.07 + 0.035);
      }
      g.gain.setValueAtTime(gain, t + n * 0.07 + 0.04);
    });
}

export function beeps(s: Scope, { gain = 0.025, rate = [2, 7] as [number, number], send = 0.3, dest = s.out }: { gain?: number; rate?: [number, number]; send?: number } & Dest = {}) {
  const notes = [880, 1175, 1320, 1568, 1760];
  s.every(rate[0], rate[1], (t) => {
    const n = randInt(1, 4);
    const pan = rand(-0.7, 0.7);
    for (let i = 0; i < n; i++) s.blip(t + i * 0.11, { freq: pick(notes), dur: rand(0.05, 0.1), type: chance(0.3) ? "square" : "sine", gain: gain * (chance(0.3) ? 0.5 : 1), attack: 0.004, filter: ["lowpass", 3000], pan, send, dest });
  });
}

export function propeller(s: Scope, { gain = 0.15, freq = 38, dest = s.out }: { gain?: number; freq?: number } & Dest = {}) {
  const am = s.gain(0.6);
  const g = s.gain(gain);
  s.chain(s.osc("sawtooth", freq), s.filter("lowpass", 240, 1), am, g, dest);
  s.chain(s.noise("brown"), s.filter("lowpass", 180), s.gain(gain * 0.8), am);
  s.lfo(am.gain, 8.5, 0.35);
  s.drift(g.gain, gain * 0.8, gain * 1.1, [2, 5], 1.5);
}

export function hovercars(s: Scope, { gain = 0.12, rate = [7, 16] as [number, number], dest = s.out }: { gain?: number; rate?: [number, number] } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const dir = chance(0.5) ? 1 : -1;
    const dur = rand(2.5, 4.2);
    s.burst(t, { color: "pink", dur, gain, attack: dur * 0.45, filter: ["bandpass", 300, 1.5], filterEnd: 1400, pan: -0.9 * dir, panEnd: 0.9 * dir, dest });
    const f = rand(150, 220);
    s.blip(t, { freq: f * 1.08, freqEnd: f * 0.86, dur, type: "sawtooth", gain: gain * 0.25, attack: dur * 0.45, filter: ["lowpass", 700], dest });
  }, rand(2, 5));
}

// ─── Music & tone ────────────────────────────────────────────────────────────

export function drone(
  s: Scope,
  { notes, type = "sawtooth", gain = 0.06, cutoff = 600, q = 1, detune = 6, lfo = 0.05, lfoDepth = 200, send = 0.2, dest = s.out }: { notes: number[]; type?: OscillatorType; gain?: number; cutoff?: number; q?: number; detune?: number; lfo?: number; lfoDepth?: number; send?: number } & Dest,
) {
  const lp = s.filter("lowpass", cutoff, q);
  const g = s.gain(gain);
  lp.connect(g);
  s.route(g, send, dest);
  for (const m of notes) for (const d of [-detune, detune]) s.osc(type, mtof(m), d).connect(lp);
  s.lfo(lp.frequency, lfo, lfoDepth);
  s.drift(g.gain, gain * 0.7, gain, [4, 9], 3);
}

export function pad(
  s: Scope,
  { chords, dur = 8, gain = 0.04, type = "triangle", cutoff = 1400, attack = 2.5, release = 4, send = 0.4, dest = s.out }: { chords: number[][]; dur?: number; gain?: number; type?: OscillatorType; cutoff?: number; attack?: number; release?: number; send?: number } & Dest,
) {
  const lp = s.filter("lowpass", cutoff, 0.5);
  const g = s.gain(1);
  lp.connect(g);
  s.route(g, send, dest);
  s.lfo(lp.frequency, 0.07, cutoff * 0.25);
  let i = 0;
  s.every(dur, dur, (t) => {
    const chord = chords[i++ % chords.length];
    chord.forEach((m, k) => s.tone(t + k * 0.06, { freq: mtof(m), dur, gain: gain / Math.sqrt(chord.length), type, attack, release, dest: lp, pan: (k / (chord.length - 1 || 1) - 0.5) * 0.6 }));
  }, 0.1);
}

export function melody(
  s: Scope,
  {
    scale,
    gain = 0.12,
    step = [0.3, 0.7] as [number, number],
    phrase = [3, 7] as [number, number],
    rest = [2, 6] as [number, number],
    inst = "pluck" as "pluck" | "bell" | "soft",
    send = 0.3,
    cutoff = 2800,
    dest = s.out,
  }: { scale: number[]; gain?: number; step?: [number, number]; phrase?: [number, number]; rest?: [number, number]; inst?: "pluck" | "bell" | "soft"; send?: number; cutoff?: number } & Dest,
) {
  let idx = Math.floor(scale.length / 2);
  s.every(rest[0], rest[1], (t) => {
    const n = randInt(phrase[0], phrase[1]);
    let tt = t;
    const pan = rand(-0.4, 0.4);
    for (let i = 0; i < n; i++) {
      idx = Math.max(0, Math.min(scale.length - 1, idx + pick([-2, -1, -1, 1, 1, 2, 0, 3, -3])));
      const f = mtof(scale[idx]);
      const g = gain * rand(0.6, 1);
      if (inst === "pluck") s.pluck(tt, { freq: f, gain: g, pan, send, cutoff, dest });
      else if (inst === "bell") s.bell(tt, { freq: f, gain: g * 0.5, decay: 2.2, partials: BELL_PARTIALS.slice(0, 4), pan, send, dest });
      else s.tone(tt, { freq: f, dur: 0.3, gain: g * 0.5, type: "sine", attack: 0.02, release: 1.2, pan, send, dest });
      if (chance(0.25) && inst === "pluck") s.pluck(tt + 0.012, { freq: mtof(scale[Math.max(0, idx - 2)]), gain: g * 0.5, pan, send, cutoff, dest });
      tt += rand(step[0], step[1]) * (chance(0.15) ? 2 : 1);
    }
  });
}

export function chimes(s: Scope, { gain = 0.05, rate = [3, 9] as [number, number], send = 0.4, scale = [84, 86, 88, 91, 93, 96], dest = s.out }: { gain?: number; rate?: [number, number]; send?: number; scale?: number[] } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const n = randInt(2, 6);
    for (let i = 0; i < n; i++) s.bell(t + i * rand(0.12, 0.35), { freq: mtof(pick(scale)), gain: gain * rand(0.4, 1), decay: 2.4, partials: GLASS_PARTIALS, pan: rand(-0.6, 0.6), send, dest });
  });
}

export function toll(s: Scope, { freq = 196, gain = 0.1, rate = [20, 45] as [number, number], decay = 7, strikes = [1, 3] as [number, number], send = 0.6, dest = s.out }: { freq?: number; gain?: number; rate?: [number, number]; decay?: number; strikes?: [number, number]; send?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const n = randInt(strikes[0], strikes[1]);
    for (let i = 0; i < n; i++) s.bell(t + i * rand(2.2, 2.8), { freq, gain, decay, pan: rand(-0.3, 0.3), send, dest });
  }, rand(4, 10));
}

export function iceSing(s: Scope, { gain = 0.06, rate = [2.5, 8] as [number, number], send = 0.7, dest = s.out }: { gain?: number; rate?: [number, number]; send?: number } & Dest = {}) {
  s.every(rate[0], rate[1], (t) => {
    const f = rand(1400, 3600);
    s.blip(t, { freq: f, freqEnd: rand(180, 480), dur: rand(0.35, 1), gain: gain * rand(0.4, 1), attack: 0.004, pan: rand(-0.9, 0.9), send, dest });
    if (chance(0.15)) s.blip(t + rand(0.3, 1), { freq: 70, freqEnd: 38, dur: 1.4, gain: gain * 2.2, attack: 0.01, send, dest });
  });
}

export function roomTone(s: Scope, { gain = 0.05, cutoff = 180, dest = s.out }: { gain?: number; cutoff?: number } & Dest = {}) {
  s.chain(s.noise("brown"), s.filter("lowpass", cutoff, 0.5), s.gain(gain), dest);
}

export function vinyl(s: Scope, { gain = 0.05, dest = s.out }: { gain?: number } & Dest = {}) {
  s.chain(s.crackle(5, [0.0002, 0.0012], 3), s.filter("highpass", 1200), s.gain(gain), dest);
}
