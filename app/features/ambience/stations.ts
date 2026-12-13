// Original ambient stations. Every one is synthesized live from the recipes below.
import type { Scope, StationRecipe } from "./engine";
import {
  beeps, bellows, birds, bubbles, chimes, clinks, coins, creaks, crickets, drips, drone, fire, footsteps, fountain, frogs, gulls,
  hammer, hooves, hovercars, hum, iceSing, insects, lapping, melody, murmur, owl, pad, pageTurn, propeller, rain, river,
  roomTone, steam, thunder, ticks, toll, typing, vinyl, waves, whirr, wind,
} from "./layers";

export type StationGroup = "hearths" | "wilds" | "weather" | "workrooms" | "skies";

// Station and group `id`s are persisted (pinned stations) — only the labels are renamed.
export const STATION_GROUPS: { id: StationGroup; label: string }[] = [
  { id: "hearths", label: "Indoors" },
  { id: "wilds", label: "Outdoors" },
  { id: "weather", label: "Weather" },
  { id: "workrooms", label: "Workspaces" },
  { id: "skies", label: "Skies & machines" },
];

export interface StationDef extends StationRecipe {
  name: string;
  /** lucide icon name */
  icon: string;
  tagline: string;
  group: StationGroup;
  /** accent colour for chips & tiles */
  hue: string;
}

const lowpassed = (s: Scope, freq: number) => s.bus(s.filter("lowpass", freq, 0.5));

export const STATION_DEFS: StationDef[] = [
  // ─── Hearths & halls ──────────────────────────────────────────────────────
  {
    id: "hearthfire-inn",
    name: "Fireside",
    icon: "beer",
    tagline: "A crackling hearth, low chatter and a lute in the corner",
    group: "hearths",
    hue: "#f0a048",
    build(s) {
      s.reverb(1.6, 3, 0.35);
      fire(s, { gain: 0.42, roar: 0.45 });
      murmur(s, { voices: 5, gain: 0.22, send: 0.4 });
      clinks(s, { gain: 0.05, rate: [3, 9] });
      footsteps(s, { gain: 0.035, rate: [10, 24], send: 0.3 });
      melody(s, { scale: [50, 53, 55, 57, 60, 62, 64, 65, 67, 69, 72], gain: 0.09, step: [0.28, 0.55], phrase: [5, 12], rest: [0.8, 3], send: 0.5, cutoff: 2400 });
    },
  },
  {
    id: "rain-library",
    name: "Rain on the Library",
    icon: "library",
    tagline: "Rain on tall windows, turning pages, a slow clock",
    group: "hearths",
    hue: "#7aa2d6",
    build(s) {
      s.reverb(2.2, 3, 0.3);
      const panel = lowpassed(s, 2600);
      rain(s, { gain: 0.55, bright: 0.85, dest: panel });
      drips(s, { gain: 0.05, rate: [0.4, 1.8], send: 0.1, low: 1800, high: 3200, dest: panel });
      ticks(s, { bpm: 44, gain: 0.03, freq: 2200, pan: 0.4, send: 0.4 });
      pageTurn(s, { gain: 0.05, rate: [16, 40] });
      roomTone(s, { gain: 0.05 });
    },
  },
  {
    id: "cathedral-hum",
    name: "Vaulted Room",
    icon: "church",
    tagline: "Cold stone, warm candles and an organ that breathes slowly",
    group: "hearths",
    hue: "#b99af0",
    build(s) {
      s.reverb(5, 2.2, 0.8);
      pad(s, {
        chords: [
          [48, 55, 60, 63, 67],
          [44, 51, 60, 63, 68],
          [46, 53, 58, 62, 65],
          [43, 50, 59, 62, 67],
        ],
        dur: 11,
        gain: 0.07,
        type: "sine",
        cutoff: 1800,
        attack: 3.5,
        release: 5,
        send: 0.8,
      });
      drone(s, { notes: [36], type: "triangle", gain: 0.05, cutoff: 300, send: 0.5 });
      toll(s, { freq: 196, gain: 0.07, rate: [28, 55], send: 0.8 });
      footsteps(s, { gain: 0.04, rate: [14, 30], send: 0.9 });
      roomTone(s, { gain: 0.04, cutoff: 260 });
    },
  },
  {
    id: "market-square",
    name: "Market Square",
    icon: "store",
    tagline: "Stall chatter, spilled coins, cart wheels and a smith two streets over",
    group: "hearths",
    hue: "#d9a066",
    build(s) {
      s.reverb(1.4, 3, 0.25);
      murmur(s, { voices: 8, gain: 0.3, send: 0.25 });
      coins(s, { gain: 0.03, rate: [4, 10] });
      hooves(s, { gain: 0.08, rate: [10, 22] });
      creaks(s, { gain: 0.03, rate: [8, 16], freq: 500 });
      hammer(s, { gain: 0.12, rate: [5, 11], far: true, freq: 1040, send: 0.6, dest: lowpassed(s, 1800) });
      birds(s, { gain: 0.04, rate: [6, 14] });
    },
  },
  {
    id: "winter-cabin",
    name: "Winter Cabin",
    icon: "snowflake",
    tagline: "Snow wind against the logs, a small fire and creaking beams",
    group: "hearths",
    hue: "#9fc6e8",
    build(s) {
      s.reverb(1.2, 3, 0.2);
      wind(s, { gain: 0.28, low: 200, high: 700, q: 1.4, howl: 0.35, dest: lowpassed(s, 1100) });
      fire(s, { gain: 0.32, roar: 0.35 });
      creaks(s, { gain: 0.04, rate: [6, 15], freq: 520 });
      ticks(s, { bpm: 52, gain: 0.018, freq: 2000, pan: -0.3 });
    },
  },
  {
    id: "courtyard-fountain",
    name: "Courtyard Fountain",
    icon: "flower-2",
    tagline: "Falling water, wind chimes and small birds in the vines",
    group: "hearths",
    hue: "#8fd1a8",
    build(s) {
      s.reverb(1.8, 3, 0.35);
      fountain(s, { gain: 0.28 });
      chimes(s, { gain: 0.035, rate: [4, 10] });
      birds(s, { gain: 0.06, rate: [2, 6], send: 0.3 });
      wind(s, { gain: 0.07, low: 600, high: 1600, q: 0.6 });
    },
  },

  // ─── Wild places ───────────────────────────────────────────────────────────
  {
    id: "harbour-dusk",
    name: "Harbour at Dusk",
    icon: "anchor",
    tagline: "Lapping water, rigging creaks, gulls and a far-off buoy bell",
    group: "wilds",
    hue: "#e08a5c",
    build(s) {
      s.reverb(2.6, 3, 0.4);
      waves(s, { gain: 0.28, period: [5, 8], bright: 0.6 });
      lapping(s, { gain: 0.14 });
      gulls(s, { gain: 0.045, rate: [6, 16] });
      creaks(s, { gain: 0.045, rate: [3, 8], freq: 760 });
      toll(s, { freq: 440, gain: 0.04, rate: [14, 28], decay: 5, strikes: [1, 2], send: 0.8 });
      wind(s, { gain: 0.08, low: 300, high: 800 });
    },
  },
  {
    id: "deepwood",
    name: "Deep Forest",
    icon: "trees",
    tagline: "Wind through old leaves and birdsong that never repeats",
    group: "wilds",
    hue: "#5fae7a",
    build(s) {
      s.reverb(2.4, 3, 0.35);
      wind(s, { gain: 0.14, low: 900, high: 2600, q: 0.5 });
      birds(s, { gain: 0.09, rate: [0.8, 3], send: 0.35 });
      birds(s, { gain: 0.05, rate: [3, 8], low: 1400, high: 2400, send: 0.6 });
      river(s, { gain: 0.05, freq: 900 });
      creaks(s, { gain: 0.025, rate: [12, 26], freq: 420, send: 0.4 });
    },
  },
  {
    id: "desert-caravan",
    name: "Desert Road",
    icon: "tent",
    tagline: "Hot wind, padded footfalls and bells swaying on the harness",
    group: "wilds",
    hue: "#e3b25a",
    build(s) {
      s.reverb(2, 3, 0.25);
      wind(s, { gain: 0.24, low: 300, high: 1300, q: 0.9 });
      const sand = s.gain(0.03);
      s.chain(s.noise("white"), s.filter("highpass", 5200), sand, s.out);
      s.drift(sand.gain, 0.005, 0.04, [1, 3], 0.8);
      hooves(s, { gain: 0.07, rate: [4, 9], padded: true });
      s.every(0.9, 1.5, (t) => {
        s.bell(t, { freq: 740 + Math.random() * 380, gain: 0.03, decay: 1.4, pan: Math.random() * 0.6 - 0.3, send: 0.4 });
      });
      drone(s, { notes: [38, 45, 50], type: "sawtooth", gain: 0.025, cutoff: 800, lfo: 0.08, lfoDepth: 300, send: 0.4 });
    },
  },
  {
    id: "cliffside-surf",
    name: "Cliffside Surf",
    icon: "waves-horizontal",
    tagline: "Big water on black rock and a salt wind that won't quit",
    group: "wilds",
    hue: "#4fb3c8",
    build(s) {
      waves(s, { gain: 0.6, period: [6, 10], bright: 1.15 });
      wind(s, { gain: 0.16, low: 400, high: 1200, q: 0.8, howl: 0.15 });
      gulls(s, { gain: 0.03, rate: [12, 26] });
    },
  },
  {
    id: "underground-river",
    name: "Underground River",
    icon: "droplets",
    tagline: "Black water under stone, drips echoing into the deep",
    group: "wilds",
    hue: "#4d7fa8",
    build(s) {
      s.reverb(4, 2.4, 0.85);
      river(s, { gain: 0.3, freq: 520 });
      drips(s, { gain: 0.09, rate: [0.5, 2.4], send: 0.9 });
      drone(s, { notes: [31, 38], type: "sine", gain: 0.05, cutoff: 200, lfo: 0.03, lfoDepth: 40, send: 0.6 });
    },
  },
  {
    id: "night-crickets",
    name: "Night Crickets",
    icon: "moon-star",
    tagline: "Warm night air, crickets, the odd frog and a patient owl",
    group: "wilds",
    hue: "#8b7fd4",
    build(s) {
      s.reverb(2.5, 3, 0.35);
      crickets(s, { count: 5, gain: 0.03 });
      frogs(s, { gain: 0.05, rate: [4, 12] });
      owl(s, { gain: 0.06 });
      wind(s, { gain: 0.06, low: 300, high: 800 });
    },
  },
  {
    id: "lantern-bog",
    name: "Marshland",
    icon: "sprout",
    tagline: "Frogs by the hundred, bubbling peat and insects in the reeds",
    group: "wilds",
    hue: "#9bbf4a",
    build(s) {
      s.reverb(1.8, 3, 0.3);
      frogs(s, { gain: 0.07, rate: [0.4, 1.4] });
      frogs(s, { gain: 0.04, rate: [0.8, 2.2], send: 0.5 });
      bubbles(s, { gain: 0.05, rate: [0.3, 1.6], low: 250, high: 700 });
      insects(s, { gain: 0.02, freq: 5200, rate: 44 });
      crickets(s, { count: 2, gain: 0.02 });
      wind(s, { gain: 0.05, low: 400, high: 900 });
    },
  },

  // ─── Weather ───────────────────────────────────────────────────────────────
  {
    id: "thunder-moor",
    name: "Thunderstorm",
    icon: "cloud-lightning",
    tagline: "Heavy rain over open moorland, rolling thunder, a howling wind",
    group: "weather",
    hue: "#8e9bb5",
    build(s) {
      rain(s, { gain: 0.6, bright: 1 });
      wind(s, { gain: 0.2, low: 200, high: 700, q: 1.2, howl: 0.35 });
      thunder(s, { gain: 0.75 });
    },
  },
  {
    id: "singing-ice",
    name: "Singing Ice",
    icon: "mountain-snow",
    tagline: "A frozen lake settling at night — long, strange, falling tones",
    group: "weather",
    hue: "#a9d8ff",
    build(s) {
      s.reverb(4.5, 2, 0.7);
      iceSing(s, { gain: 0.05 });
      wind(s, { gain: 0.1, low: 250, high: 600, q: 1.5, howl: 0.12 });
    },
  },
  {
    id: "canopy-rain",
    name: "Canopy Rain",
    icon: "leaf",
    tagline: "Warm rain on broad leaves, cicadas and bright calls",
    group: "weather",
    hue: "#4fbf8f",
    build(s) {
      s.reverb(2, 3, 0.35);
      rain(s, { gain: 0.38, bright: 1.1, patter: 1.4 });
      drips(s, { gain: 0.05, rate: [0.2, 0.9], send: 0.2, low: 700, high: 1600 });
      birds(s, { gain: 0.07, rate: [1, 4], low: 2600, high: 5200, send: 0.4 });
      insects(s, { gain: 0.025, freq: 6400, rate: 36 });
    },
  },

  // ─── Workrooms ─────────────────────────────────────────────────────────────
  {
    id: "writers-desk",
    name: "Writers' Desk",
    icon: "pen-line",
    tagline: "A late lamp, soft keys, a patient clock and warm chords",
    group: "workrooms",
    hue: "#c4b5fd",
    build(s) {
      s.reverb(2, 3, 0.35);
      pad(s, {
        chords: [
          [57, 60, 64, 67],
          [53, 57, 60, 64],
          [50, 57, 60, 65],
          [52, 55, 59, 62],
        ],
        dur: 8,
        gain: 0.06,
        type: "triangle",
        cutoff: 1000,
        attack: 1.8,
        release: 3.5,
        send: 0.5,
      });
      typing(s, { gain: 0.035, rate: [4, 11] });
      ticks(s, { bpm: 60, gain: 0.02, freq: 2400, pan: 0.35 });
      rain(s, { gain: 0.08, bright: 0.7, dest: lowpassed(s, 1800) });
      vinyl(s, { gain: 0.04 });
    },
  },
  {
    id: "ember-forge",
    name: "Forge",
    icon: "flame",
    tagline: "Roaring coals, a heaving bellows and the ring of the anvil",
    group: "workrooms",
    hue: "#ff7a45",
    build(s) {
      s.reverb(1.6, 3, 0.3);
      fire(s, { gain: 0.45, roar: 0.9, crackle: 0.8 });
      bellows(s, { gain: 0.22 });
      hammer(s, { gain: 0.2, rate: [3.5, 7], send: 0.4 });
      steam(s, { gain: 0.05, rate: [18, 40] });
    },
  },
  {
    id: "clockwork-workshop",
    name: "Machine Shop",
    icon: "cog",
    tagline: "A hundred small gears, three clocks and a music box",
    group: "workrooms",
    hue: "#d4b36a",
    build(s) {
      s.reverb(1.4, 3, 0.3);
      ticks(s, { bpm: 60, gain: 0.04, freq: 2800, pan: 0 });
      ticks(s, { bpm: 90, gain: 0.025, freq: 4200, pan: -0.55 });
      ticks(s, { bpm: 144, gain: 0.018, freq: 1900, pan: 0.55 });
      whirr(s, { gain: 0.012, freq: 92 });
      melody(s, { scale: [72, 74, 76, 79, 81, 84, 86, 88], inst: "bell", gain: 0.09, step: [0.25, 0.4], phrase: [4, 9], rest: [6, 14], send: 0.4 });
      roomTone(s, { gain: 0.03 });
    },
  },

  // ─── Skies & stars ─────────────────────────────────────────────────────────
  {
    id: "starship-engine",
    name: "Starship Engine Room",
    icon: "rocket",
    tagline: "Reactor thrum, coolant hiss and chattering consoles",
    group: "skies",
    hue: "#6aa8ff",
    build(s) {
      s.reverb(1.8, 3, 0.3);
      drone(s, { notes: [29, 36, 41], type: "sawtooth", gain: 0.09, cutoff: 220, lfo: 0.06, lfoDepth: 80, send: 0.2 });
      const throb = s.gain(0.5);
      s.chain(s.osc("sine", 55), throb, s.gain(0.12), s.out);
      s.lfo(throb.gain, 1.3, 0.45);
      roomTone(s, { gain: 0.12, cutoff: 110 });
      hum(s, { gain: 0.012, freq: 120 });
      beeps(s, { gain: 0.018, rate: [2, 6] });
      steam(s, { gain: 0.04, rate: [9, 22] });
      ticks(s, { bpm: 84, gain: 0.02, freq: 900, send: 0.4 });
    },
  },
  {
    id: "observatory",
    name: "Observatory",
    icon: "telescope",
    tagline: "Slow starlit chords under the dome while the gears turn",
    group: "skies",
    hue: "#7b8cff",
    build(s) {
      s.reverb(4.5, 2.2, 0.75);
      pad(s, {
        chords: [
          [53, 60, 64, 67, 71],
          [55, 62, 66, 69, 74],
          [52, 59, 64, 67, 71],
          [50, 57, 62, 66, 69],
        ],
        dur: 12,
        gain: 0.06,
        type: "sine",
        cutoff: 2200,
        attack: 4,
        release: 6,
        send: 0.9,
      });
      melody(s, { scale: [79, 81, 83, 84, 86, 88, 91], inst: "bell", gain: 0.05, step: [0.6, 1.4], phrase: [2, 4], rest: [5, 12], send: 0.9 });
      whirr(s, { gain: 0.006, freq: 70 });
      wind(s, { gain: 0.04, low: 300, high: 700 });
    },
  },
  {
    id: "airship-deck",
    name: "Open Deck",
    icon: "wind",
    tagline: "Propellers thrumming, taut ropes and high clean wind",
    group: "skies",
    hue: "#9fb8d8",
    build(s) {
      s.reverb(1.5, 3, 0.2);
      wind(s, { gain: 0.26, low: 350, high: 1400, q: 0.8, howl: 0.25 });
      propeller(s, { gain: 0.12 });
      creaks(s, { gain: 0.04, rate: [3, 7], freq: 900 });
      toll(s, { freq: 880, gain: 0.03, rate: [30, 60], decay: 2.5, strikes: [2, 2], send: 0.3 });
    },
  },
  {
    id: "neon-alley",
    name: "Neon Alley",
    icon: "zap",
    tagline: "Rain on wet steel, buzzing signs and skimmers overhead",
    group: "skies",
    hue: "#ff5fa2",
    build(s) {
      s.reverb(2.2, 2.6, 0.4);
      rain(s, { gain: 0.42, bright: 0.95 });
      hum(s, { gain: 0.02, freq: 50, flicker: true });
      hovercars(s, { gain: 0.1 });
      drips(s, { gain: 0.04, rate: [0.3, 1.2], send: 0.5 });
      pad(s, { chords: [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 58]], dur: 10, gain: 0.035, type: "sawtooth", cutoff: 500, attack: 3, release: 5, send: 0.6 });
    },
  },
  {
    id: "orbital-drift",
    name: "Orbital Drift",
    icon: "orbit",
    tagline: "Air recyclers, soft telemetry and the planet turning below",
    group: "skies",
    hue: "#5bc0eb",
    build(s) {
      s.reverb(3.5, 2.4, 0.6);
      const air = s.gain(0.1);
      s.chain(s.noise("pink"), s.filter("lowpass", 900, 0.5), air, s.out);
      s.drift(air.gain, 0.07, 0.12, [4, 9], 3);
      pad(s, {
        chords: [
          [50, 57, 61, 64, 69],
          [47, 54, 59, 62, 66],
          [45, 52, 57, 61, 64],
        ],
        dur: 13,
        gain: 0.05,
        type: "sine",
        cutoff: 1600,
        attack: 5,
        release: 6,
        send: 0.8,
      });
      beeps(s, { gain: 0.012, rate: [6, 15], send: 0.7 });
      drone(s, { notes: [26], type: "sine", gain: 0.06, cutoff: 120, lfo: 0.02, lfoDepth: 10 });
    },
  },
];

// Loudness trims, measured offline (OfflineAudioContext, 20 s RMS) so stations sit near -25 dBFS.
// Sparse stations (crickets, ice, clocks) are aimed a little lower on purpose — silence is part of them.
const LEVELS: Record<string, number> = {
  "hearthfire-inn": 1.25,
  "rain-library": 1.25,
  "cathedral-hum": 1,
  "market-square": 2.8,
  "winter-cabin": 1.45,
  "courtyard-fountain": 2.3,
  "harbour-dusk": 2,
  deepwood: 2.6,
  "desert-caravan": 1.6,
  "cliffside-surf": 1,
  "underground-river": 0.75,
  "night-crickets": 5,
  "lantern-bog": 5,
  "thunder-moor": 0.7,
  "singing-ice": 4,
  "canopy-rain": 1.7,
  "writers-desk": 1.6,
  "ember-forge": 0.65,
  "clockwork-workshop": 3.8,
  "starship-engine": 0.6,
  observatory: 1.1,
  "airship-deck": 1.2,
  "neon-alley": 1.45,
  "orbital-drift": 0.72,
};
for (const d of STATION_DEFS) d.level = LEVELS[d.id] ?? 1;

export const STATION_BY_ID = new Map(STATION_DEFS.map((d) => [d.id, d]));
export const DEFAULT_PINS = ["hearthfire-inn", "rain-library", "writers-desk"];
