// Pixel label font for real-world maps. MapLibre draws text from SDF glyph PBFs and no public glyph
// server ships a pixel font, so the `tl-glyphs://` protocol renders those PBFs in the browser with
// TinySDF from the bundled Pixelify Sans (OFL), and proxies every other font stack to GLYPHS_URL.
// Only the regular weight: from 600 up Pixelify's C and G close into O and B at label sizes.
import TinySDF from "@mapbox/tiny-sdf";
import cyrillic from "@fontsource/pixelify-sans/files/pixelify-sans-cyrillic-400-normal.woff2?url";
import latinExt from "@fontsource/pixelify-sans/files/pixelify-sans-latin-ext-400-normal.woff2?url";
import latin from "@fontsource/pixelify-sans/files/pixelify-sans-latin-400-normal.woff2?url";
import type * as ML from "maplibre-gl";
import { GLYPHS_PROTOCOL, GLYPHS_URL, PIXEL_FONT } from "./config";

const FAMILY = "LF Pixel";
const FACES: Array<[url: string, unicodeRange: string]> = [
  [
    latin,
    "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
  ],
  [
    latinExt,
    "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF",
  ],
  [cyrillic, "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116"],
];

// Glyph PBF layout MapLibre expects: 24px em, 3px SDF border. TinySDF's `top` is measured from the
// baseline; server glyphs use an origin above the em box — MapLibre aligns its own TinySDF glyphs
// with the same 27px shift.
const FONT_SIZE = 24;
const BORDER = 3;
const TOP_SHIFT = 27;

let fontsReady: Promise<unknown> | null = null;
/** Registers the bundled faces once; a face that fails to load falls back to sans-serif. */
const loadFonts = () =>
  (fontsReady ??= Promise.allSettled(
    FACES.map(async ([url, unicodeRange]) => {
      const face = new FontFace(FAMILY, `url(${url}) format("woff2")`, { unicodeRange });
      document.fonts.add(await face.load());
    }),
  ));

/** Minimal protobuf writer for the glyphs.proto schema. */
class Writer {
  buf = new Uint8Array(4096);
  pos = 0;
  private grow(n: number) {
    if (this.pos + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.pos + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf);
    this.buf = next;
  }
  varint(v: number) {
    this.grow(10);
    while (v > 0x7f) {
      this.buf[this.pos++] = (v & 0x7f) | 0x80;
      v = Math.floor(v / 128);
    }
    this.buf[this.pos++] = v;
  }
  uint(field: number, v: number) {
    this.varint(field << 3);
    this.varint(v);
  }
  sint(field: number, v: number) {
    this.uint(field, ((v << 1) ^ (v >> 31)) >>> 0);
  }
  bytes(field: number, b: Uint8Array) {
    this.varint((field << 3) | 2);
    this.varint(b.length);
    this.grow(b.length);
    this.buf.set(b, this.pos);
    this.pos += b.length;
  }
  string(field: number, s: string) {
    this.bytes(field, new TextEncoder().encode(s));
  }
  finish() {
    return this.buf.subarray(0, this.pos);
  }
}

let sdf: TinySDF | null = null;

/** glyphs { fontstack { name, range, glyph* } } for 256 code points starting at `start`. */
function encodeRange(start: number): ArrayBuffer {
  sdf ??= new TinySDF({ fontSize: FONT_SIZE, buffer: BORDER, radius: 8, cutoff: 0.25, fontFamily: `"${FAMILY}", sans-serif` });
  const fs = new Writer();
  fs.string(1, PIXEL_FONT);
  fs.string(2, `${start}-${start + 255}`);
  for (let id = start; id <= start + 255; id++) {
    const ch = sdf.draw(String.fromCodePoint(id));
    const g = new Writer();
    g.uint(1, id);
    if (ch.glyphWidth > 0 && ch.glyphHeight > 0) g.bytes(2, new Uint8Array(ch.data.buffer, ch.data.byteOffset, ch.data.byteLength));
    g.uint(3, ch.glyphWidth);
    g.uint(4, ch.glyphHeight);
    g.sint(5, Math.round(ch.glyphLeft));
    g.sint(6, Math.round(ch.glyphTop - TOP_SHIFT));
    g.uint(7, Math.round(ch.glyphAdvance));
    fs.bytes(3, g.finish());
  }
  const root = new Writer();
  root.bytes(1, fs.finish());
  return root.finish().slice().buffer;
}

const ranges = new Map<number, Promise<ArrayBuffer>>();
const registered = new WeakSet<object>();

/** Installs the `tl-glyphs://` protocol on this maplibre-gl module (idempotent). */
export function registerGlyphProtocol(ml: typeof ML) {
  if (registered.has(ml)) return;
  registered.add(ml);
  ml.addProtocol(GLYPHS_PROTOCOL, async (params, abort) => {
    const m = /^[\w-]+:\/\/(.+)\/(\d+)-\d+/.exec(params.url);
    if (!m) throw new Error(`Bad glyph URL: ${params.url}`);
    const stack = decodeURIComponent(m[1]);
    const start = Number(m[2]);
    if (stack !== PIXEL_FONT) {
      const res = await fetch(GLYPHS_URL.replace("{fontstack}", stack).replace("{range}", `${start}-${start + 255}`), { signal: abort.signal });
      if (!res.ok) throw new Error(`Glyphs ${stack} ${start}: HTTP ${res.status}`);
      return { data: await res.arrayBuffer() };
    }
    let pending = ranges.get(start);
    if (!pending) ranges.set(start, (pending = loadFonts().then(() => encodeRange(start))));
    // A copy: MapLibre may transfer (detach) the buffer it receives.
    return { data: (await pending).slice(0) };
  });
}
