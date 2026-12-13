/**
 * Procedural media for the sample worlds' tool documents (tools section of ./lib.ts).
 * Everything is generated at seed time — original, no external assets, no licences to track:
 *   buildWav(spec)   → a short 16-bit mono WAV (bells, plucks, pulses, noise beds, drones)
 *   buildPdf(spec)   → a simple text PDF (title, headings, paragraphs, bullets, an optional stamp)
 */

// ─── Short audio clips (WAV) ────────────────────────────────────────────────

export interface ToneSpec {
  seconds: number;
  /** Notes: start time (s), frequency (Hz), duration (s). */
  notes?: Array<{ at: number; freq: number; dur: number; gain?: number; kind?: "bell" | "pluck" | "sine" | "pulse" }>;
  /** A filtered-noise bed (rain, ambience static, wind). */
  noise?: { gain: number; kind: "rain" | "static" | "wind" };
  /** A held low tone. */
  drone?: { freq: number; gain: number };
  seed?: number;
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildWav(spec: ToneSpec, sampleRate = 22050): Buffer {
  const n = Math.round(spec.seconds * sampleRate);
  const out = new Float32Array(n);
  const rnd = mulberry(spec.seed ?? 7);
  for (const note of spec.notes ?? []) {
    const start = Math.round(note.at * sampleRate);
    const len = Math.min(n - start, Math.round(note.dur * sampleRate));
    const kind = note.kind ?? "bell";
    const partials: Array<[number, number, number]> =
      kind === "bell" ? [[1, 1, 1.4], [2.0, 0.5, 2.2], [2.76, 0.35, 3], [5.4, 0.18, 5], [8.93, 0.08, 8]] : kind === "pluck" ? [[1, 1, 5], [2, 0.45, 8], [3, 0.2, 12]] : [[1, 1, 1.5]];
    for (let i = 0; i < len; i++) {
      const t = i / sampleRate;
      const attack = Math.min(1, t / (kind === "pulse" ? 0.01 : 0.004));
      let s = 0;
      for (const [mult, amp, decay] of partials) s += Math.sin(2 * Math.PI * note.freq * mult * t) * amp * Math.exp(-t * decay);
      if (kind === "pulse") s = Math.sin(2 * Math.PI * note.freq * t) * (t < note.dur * 0.8 ? 1 : Math.max(0, 1 - (t - note.dur * 0.8) / (note.dur * 0.2)));
      out[start + i] += s * attack * (note.gain ?? 0.5);
    }
  }
  if (spec.noise) {
    let lp = 0;
    const k = spec.noise.kind === "rain" ? 0.45 : spec.noise.kind === "wind" ? 0.03 : 0.8;
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      lp += (rnd() * 2 - 1 - lp) * k;
      let s = lp;
      if (spec.noise.kind === "wind") s *= 3 * (0.55 + 0.45 * Math.sin(t * 0.9) * Math.sin(t * 0.37 + 1));
      if (spec.noise.kind === "rain" && rnd() < 0.0025) s += (rnd() - 0.5) * 1.6;
      if (spec.noise.kind === "static") s *= 0.6 + 0.4 * Math.sin(t * 13);
      out[i] += s * spec.noise.gain;
    }
  }
  if (spec.drone) for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    out[i] += (Math.sin(2 * Math.PI * spec.drone.freq * t) + 0.5 * Math.sin(2 * Math.PI * spec.drone.freq * 1.503 * t + Math.sin(t * 0.7))) * spec.drone.gain;
  }
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  const scale = peak > 0 ? 0.85 / peak : 0;
  const fade = Math.round(0.05 * sampleRate);
  const pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / fade, (n - 1 - i) / fade);
    pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out[i] * scale * env * 32767))), i * 2);
  }
  const head = Buffer.alloc(44);
  head.write("RIFF", 0);
  head.writeUInt32LE(36 + pcm.length, 4);
  head.write("WAVE", 8);
  head.write("fmt ", 12);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(sampleRate, 24);
  head.writeUInt32LE(sampleRate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write("data", 36);
  head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
}

// ─── One-page handouts (PDF) ────────────────────────────────────────────────

export interface PdfSpec {
  title: string;
  subtitle?: string;
  /** Paragraphs; "## " starts a heading, "- " a bullet. */
  body: string[];
  footer?: string;
  /** Red rubber-stamp text in the top-right corner (e.g. "CONFIDENTIAL"). */
  stamp?: string;
}

const WIN_ANSI: Record<string, number> = { "‘": 0o221, "’": 0o222, "“": 0o223, "”": 0o224, "•": 0o225, "–": 0o226, "—": 0o227, "…": 0o205, "€": 0o200 };
function pdfText(s: string) {
  let out = "";
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (ch === "(" || ch === ")" || ch === "\\") out += `\\${ch}`;
    else if (code >= 32 && code < 127) out += ch;
    else if (WIN_ANSI[ch]) out += `\\${WIN_ANSI[ch].toString(8)}`;
    else if (code >= 160 && code < 256) out += `\\${code.toString(8)}`;
    else out += "?";
  }
  return out;
}

function wrap(text: string, maxChars: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if ((line + " " + word).trim().length > maxChars) {
      if (line) lines.push(line);
      line = word;
    } else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

export function buildPdf(spec: PdfSpec): Buffer {
  const W = 595;
  const H = 842;
  const M = 64;
  const pages: string[][] = [[]];
  let y = H - M;
  const page = () => pages[pages.length - 1];
  const need = (h: number) => {
    if (y - h < M + 30) {
      pages.push([]);
      y = H - M;
    }
  };
  const text = (font: string, size: number, x: number, s: string) => page().push(`BT /${font} ${size} Tf ${x} ${y.toFixed(1)} Td (${pdfText(s)}) Tj ET`);

  need(40);
  text("F2", 22, M, spec.title);
  y -= 22;
  if (spec.subtitle) {
    text("F3", 12, M, spec.subtitle);
    y -= 14;
  }
  page().push(`0.55 0.45 0.35 RG 1.2 w ${M} ${y.toFixed(1)} m ${W - M} ${y.toFixed(1)} l S 0 0 0 RG`);
  y -= 24;
  if (spec.stamp) page().push(`q 0.75 0.1 0.1 rg 0.75 0.1 0.1 RG 1.5 w ${W - M - 150} ${H - M - 8} 150 30 re S BT /F2 13 Tf ${W - M - 140} ${H - M + 2} Td (${pdfText(spec.stamp)}) Tj ET Q`);
  for (const para of spec.body) {
    if (para.startsWith("## ")) {
      need(30);
      y -= 6;
      text("F2", 13, M, para.slice(3));
      y -= 19;
      continue;
    }
    const bullet = para.startsWith("- ");
    const lines = wrap(bullet ? para.slice(2) : para, bullet ? 84 : 88);
    for (const [i, l] of lines.entries()) {
      need(15);
      if (bullet && i === 0) text("F1", 11, M + 4, "•");
      text("F1", 11, bullet ? M + 16 : M, l);
      y -= 15;
    }
    y -= 7;
  }
  if (spec.footer) pages.forEach((p, i) => p.push(`BT /F3 9 Tf ${M} ${M - 20} Td (${pdfText(`${spec.footer} · ${i + 1}/${pages.length}`)}) Tj ET`));

  const objs: string[] = [];
  const add = (s: string) => objs.push(s) - 1 + 1;
  add("<< /Type /Catalog /Pages 2 0 R >>");
  add("PAGES");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Times-Italic /Encoding /WinAnsiEncoding >>");
  const kids: number[] = [];
  for (const p of pages) {
    const stream = p.join("\n");
    const contentId = add(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>`));
  }
  objs[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
  let body = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(body, "latin1"));
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(body, "latin1");
  body += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  body += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, "latin1");
}

// ─── Extensions (sandbox) sample tool ─────────────────────────────────────────

/** "Progress Clocks" — an original extension (one HTML file using the lf SDK). Data: { clocks: Clock[] }. */
export const PROGRESS_CLOCKS_CODE = `<!-- Progress Clocks: segmented clocks for countdowns, projects and looming threats. -->
<style>
  body { font: 13px/1.45 system-ui, sans-serif; color: var(--tl-text); margin: 14px; }
  #grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .clock { border: 1px solid #ffffff1f; border-radius: 14px; padding: 10px; background: #ffffff08; text-align: center; }
  .clock h3 { font-size: 13px; margin: 6px 0 2px; }
  .clock p { margin: 0; font-size: 11px; opacity: .7; }
  .clock .count { font: 600 11px ui-monospace, monospace; opacity: .8; }
  .chip { display: inline-block; margin-top: 6px; padding: 2px 8px; border-radius: 999px; background: #ffffff14; font-size: 11px; cursor: pointer; border: 0; color: inherit; }
  svg { width: 96px; height: 96px; }
  svg path { stroke: #0b0b10; stroke-width: 2; transition: fill .15s; }
  .ro svg path { cursor: default; }
  svg path.seg { cursor: pointer; }
  form { display: flex; gap: 6px; margin-top: 14px; flex-wrap: wrap; }
  input, button.add { font: inherit; color: inherit; background: #ffffff10; border: 1px solid #ffffff22; border-radius: 8px; padding: 5px 8px; }
  input[name=name] { flex: 1; min-width: 120px; }
  input[name=segments] { width: 64px; }
  .empty { opacity: .6; padding: 20px; text-align: center; }
</style>
<div id="grid"></div>
<form id="add"><input name="name" placeholder="New clock…" /><input name="segments" type="number" min="2" max="12" value="4" /><button class="add">Add clock</button></form>
<script>
  let clocks = [];
  let cards = [];
  const NS = "http://www.w3.org/2000/svg";

  function wedge(cx, cy, r, a0, a1) {
    const p = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    const [x0, y0] = p(a0), [x1, y1] = p(a1);
    return "M" + cx + " " + cy + " L" + x0 + " " + y0 + " A" + r + " " + r + " 0 " + (a1 - a0 > Math.PI ? 1 : 0) + " 1 " + x1 + " " + y1 + " Z";
  }

  function save() { lf.setData({ clocks }); }

  function render() {
    const grid = document.getElementById("grid");
    grid.innerHTML = "";
    document.body.classList.toggle("ro", lf.readOnly);
    if (!clocks.length) {
      const d = document.createElement("div");
      d.className = "empty";
      d.textContent = lf.readOnly ? "No clocks yet." : "Add a clock for anything that ticks towards trouble.";
      grid.appendChild(d);
    }
    clocks.forEach((c, idx) => {
      const box = document.createElement("div");
      box.className = "clock";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("viewBox", "0 0 100 100");
      const n = Math.max(1, c.segments || 4);
      for (let i = 0; i < n; i++) {
        const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / n, a1 = a0 + (2 * Math.PI) / n;
        const path = document.createElementNS(NS, "path");
        path.setAttribute("d", n === 1 ? "M50 4 A46 46 0 1 1 49.99 4 Z" : wedge(50, 50, 46, a0, a1));
        path.setAttribute("fill", i < (c.filled || 0) ? (c.color || "var(--tl-accent)") : "#ffffff14");
        if (!lf.readOnly) {
          path.classList.add("seg");
          path.onclick = () => { clocks[idx] = { ...c, filled: c.filled === i + 1 ? i : i + 1 }; save(); render(); };
        }
        svg.appendChild(path);
      }
      box.appendChild(svg);
      const h = document.createElement("h3");
      h.textContent = c.name || "Clock";
      box.appendChild(h);
      const count = document.createElement("div");
      count.className = "count";
      count.textContent = (c.filled || 0) + " / " + n + ((c.filled || 0) >= n ? " · done" : "");
      box.appendChild(count);
      if (c.note) { const p = document.createElement("p"); p.textContent = c.note; box.appendChild(p); }
      const card = c.cardId && cards.find((x) => x.id === c.cardId);
      if (card) {
        const chip = document.createElement("button");
        chip.className = "chip";
        chip.textContent = "↗ " + card.title;
        chip.onclick = () => lf.openCard(card.id);
        box.appendChild(chip);
      }
      grid.appendChild(box);
    });
  }

  lf.ready(async ({ data, readOnly }) => {
    clocks = data.clocks || [];
    if (readOnly) document.getElementById("add").style.display = "none";
    render();
    try { cards = await lf.listCards(); render(); } catch (e) {}
  });
  lf.onData((data) => { clocks = data.clocks || []; render(); });

  document.getElementById("add").onsubmit = (e) => {
    e.preventDefault();
    const f = e.target;
    const name = f.name.value.trim();
    if (!name) return;
    clocks.push({ id: Math.random().toString(36).slice(2, 10), name, segments: Math.min(12, Math.max(2, Number(f.segments.value) || 4)), filled: 0 });
    f.name.value = "";
    save();
    render();
  };
</script>
`;
