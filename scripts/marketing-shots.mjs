/**
 * Captures the real UI for the marketing pages.
 *
 * Drives a headless Chrome over the DevTools Protocol (no Playwright/Puppeteer dependency — Node's
 * built-in WebSocket is enough), signs in as the seeded demo user, opens each surface in the sample
 * worlds and screenshots it. Output lands in public/marketing/ as webp.
 *
 *   npm run dev            # the app must be running
 *   node scripts/marketing-shots.mjs
 *
 * Shots deliberately spread across sample worlds: no single genre should look like the default.
 */
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const BASE = process.env.SHOT_BASE ?? "http://localhost:5180";
const EMAIL = "demo@throughline.local";
const PASSWORD = "throughline";
const OUT = "public/marketing";
const PORT = 9333;
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

/** Viewport captured at 2× and downscaled, so the webp is crisp on retina without shipping 4K pixels. */
const W = 1440;
const H = 900;
const OUT_W = 1280;

/**
 * The nine seeded sample worlds, and nothing else. The capture signs in as the demo user, which owns
 * only these — but the allowlist is here so a stray id can never put someone's own world in a public
 * marketing image, whatever account the script is pointed at.
 */
const SAMPLE_WORLDS = {
  aldermere: "m695b5z0s9n0",
  juniper: "02idi37mqvst",
  ashen: "cx4swl0ztxmf",
  vellmark: "l6i9j5mkzyqp",
  ostrell: "t7dpw28rsyir",
  lockhaven: "7pvzwb6ivo1i",
  maplewood: "ay1s8wup2tq6",
  cinder: "mv6nujlj1zxf",
  brinewake: "xwrv50lxrns8",
};
const SAMPLE_IDS = new Set(Object.values(SAMPLE_WORLDS));

const w = (id, worldId) => {
  if (!SAMPLE_IDS.has(worldId)) throw new Error(`Refusing to capture a world that is not a sample world: ${worldId}`);
  return `${BASE}/worlds/${worldId}/editor/${id}`;
};

const SHOTS = [
  // ── Documents, one per extension, spread across sample worlds ──
  { name: "map", url: w("4pjlucu46t70", "7pvzwb6ivo1i"), settle: 2600 },
  { name: "map-real", url: w("nhgr4hrlbyu3", "l6i9j5mkzyqp"), settle: 4200 },
  { name: "canvas", url: w("purc6z5vm7di", "m695b5z0s9n0"), settle: 2400 },
  { name: "timeline", url: w("7nwaz5hvp39y", "7pvzwb6ivo1i"), settle: 2200 },
  { name: "tree", url: w("f7z9nlzt0ca7", "m695b5z0s9n0"), settle: 2600 },
  { name: "graph", url: w("qsg3ny9pkpfw", "ay1s8wup2tq6"), settle: 3000 },
  { name: "chat", url: w("wj0dsbwagrje", "ay1s8wup2tq6"), settle: 2000 },
  { name: "dialogue", url: w("n4h9xb4wa8xg", "7pvzwb6ivo1i"), settle: 2400 },
  { name: "conversation", url: w("lr6xc588ybb7", "m695b5z0s9n0"), settle: 2000 },
  { name: "notes", url: w("kcbh8yh5pk0h", "xwrv50lxrns8"), settle: 1800 },
  { name: "table", url: w("gho43vrzuwo8", "7pvzwb6ivo1i"), settle: 2000 },
  { name: "dictionary", url: w("5shd3mt0zj5m", "m695b5z0s9n0"), settle: 2000 },
  { name: "embed", url: w("jrn7pwb8vwbn", "t7dpw28rsyir"), settle: 2400 },
  { name: "clocks", url: w("88tlstmygh2w", "7pvzwb6ivo1i"), settle: 2200 },
  { name: "soundscape", url: w("v3nfk484yhqr", "mv6nujlj1zxf"), settle: 2200 },
  { name: "trade-routes", url: w("iakmfmd78ie4", "l6i9j5mkzyqp"), settle: 2600 },
  // Story flows open through Manuscript, not the document editor, and take a beat to load.
  { name: "storyflow", url: `${BASE}/worlds/7pvzwb6ivo1i/manuscript/q4dkzl25nj73`, settle: 5000 },
  { name: "card", url: w("3do8l85zsve8", "02idi37mqvst"), settle: 2200 },

  // ── Workspace surfaces ──
  { name: "home", url: `${BASE}/worlds/02idi37mqvst`, settle: 2200 },
  { name: "worlds", url: `${BASE}/worlds`, settle: 1600, crop: null },
  { name: "manuscript", url: `${BASE}/worlds/l6i9j5mkzyqp/manuscript`, settle: 2200 },
  { name: "tools", url: `${BASE}/worlds/mv6nujlj1zxf/tools`, settle: 2000 },
  { name: "wiki", url: `${BASE}/worlds/mv6nujlj1zxf/wiki`, settle: 2600 },

  // ── What a reader sees ──
  { name: "wiki-public", url: `${BASE}/wiki/the-lockhaven-casebook-crime-mystery`, settle: 2600, crop: null },
  { name: "play", url: `${BASE}/play/the-early-shift`, settle: 3200, crop: null },
  // The title card is not the interesting part — start the story so the choices are on screen.
  { name: "play-scene", url: `${BASE}/play/the-early-shift`, settle: 3200, click: "Begin", after: 2200, crop: null },

  // The palette only exists once it is opened, so this shot presses the shortcut first.
  { name: "palette", url: `${BASE}/worlds/l6i9j5mkzyqp`, settle: 2000, keys: "k", crop: null },
];

/* ─── CDP plumbing ───────────────────────────────────────────────────────── */

let ws;
let nextId = 1;
const pending = new Map();

function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The page target, not the browser target — Page.* / Runtime.* only exist on a page. */
async function waitForPageTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      if (r.ok) {
        const page = (await r.json()).find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await sleep(250);
  }
  throw new Error("Chrome did not expose a page target on the debugging port");
}

/** Navigate and wait for the load event, then let the app settle (canvas/map renders are async). */
async function goto(url, settle) {
  const loaded = new Promise((res) => {
    const off = (m) => {
      if (m.method === "Page.loadEventFired") {
        listeners.delete(off);
        res();
      }
    };
    listeners.add(off);
  });
  await send("Page.navigate", { url });
  await Promise.race([loaded, sleep(15000)]);
  await sleep(settle);
}

const listeners = new Set();

/* ─── Run ────────────────────────────────────────────────────────────────── */

const profile = join(tmpdir(), `tl-shots-${Date.now()}`);
await mkdir(OUT, { recursive: true });

const chrome = spawn(
  CHROME,
  [
    "--headless=new",
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${profile}`,
    `--window-size=${W},${H}`,
    "--hide-scrollbars",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-extensions",
    "--force-color-profile=srgb",
    "about:blank",
  ],
  { stdio: "ignore" },
);

try {
  const wsUrl = await waitForPageTarget();
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(`${m.error.message} (${JSON.stringify(m.error.data ?? "")})`)) : res(m.result);
    } else {
      for (const l of [...listeners]) l(m);
    }
  };

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: false });

  // Sign in as the seeded demo user.
  await goto(`${BASE}/login`, 900);
  await send("Runtime.evaluate", {
    expression: `(() => {
      const f = document.querySelector('form[method="post"]');
      const set = (n, v) => {
        const el = f.querySelector('[name="' + n + '"]');
        const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
        Object.getOwnPropertyDescriptor(proto.prototype, 'value').set.call(el, v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      set('email', ${JSON.stringify(EMAIL)});
      set('password', ${JSON.stringify(PASSWORD)});
      f.requestSubmit();
    })()`,
    awaitPromise: false,
  });
  await sleep(3500);

  const who = await send("Runtime.evaluate", { expression: "location.pathname", returnByValue: true });
  if (String(who.result.value).includes("/login")) throw new Error("Login failed — is the sample data seeded? (npm run db:seed)");
  console.log("signed in →", who.result.value);

  const only = process.argv.slice(2);
  for (const shot of SHOTS.filter((x) => !only.length || only.includes(x.name))) {
    await goto(shot.url, shot.settle);
    if (shot.keys) {
      for (const type of ["keyDown", "keyUp"]) {
        await send("Input.dispatchKeyEvent", {
          type,
          key: shot.keys,
          code: `Key${shot.keys.toUpperCase()}`,
          windowsVirtualKeyCode: shot.keys.toUpperCase().charCodeAt(0),
          modifiers: 4, // meta
          commands: [],
        });
      }
      await sleep(900);
    }
    // Collapse the sidebar: it is navigation, the same in every shot, and not the thing being shown.
    await send("Runtime.evaluate", {
      expression: `(() => {
        const b = document.querySelector('[aria-label="Close sidebar"], [aria-label="Tutup sidebar"]');
        if (b) b.click();
        return !!b;
      })()`,
      returnByValue: true,
    });
    await sleep(500);

    // Dismiss first-run tours only. Scoped to role="dialog" — an unscoped "click every close button"
    // also hits the editor's own close control and leaves an empty workspace in the shot.
    await send("Runtime.evaluate", {
      expression: `[...document.querySelectorAll('[role="dialog"] [aria-label*="Close" i], [role="dialog"] [aria-label*="Dismiss" i], [role="dialog"] [aria-label*="Tutup" i]')].forEach((b) => b.click())`,
    });
    await sleep(400);
    if (shot.click) {
      await send("Runtime.evaluate", {
        expression: `(() => {
          const t = ${JSON.stringify(shot.click)};
          const el = [...document.querySelectorAll('button, a')].find((n) => n.textContent.trim() === t);
          if (el) el.click();
          return !!el;
        })()`,
        returnByValue: true,
      });
      await sleep(shot.after ?? 1500);
    }
    let clip;
    if (shot.crop !== null) {
      const sel = shot.crop ?? "main";
      const r = await send("Runtime.evaluate", {
        expression: `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null;
          const b = el.getBoundingClientRect();
          return { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) }; })()`,
        returnByValue: true,
      });
      if (r.result.value?.width > 200) clip = { ...r.result.value, scale: 2 };
      else console.warn(`  (no "${sel}" to crop to — capturing the full viewport)`);
    }
    const { data } = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false, ...(clip ? { clip } : {}) });
    const png = Buffer.from(data, "base64");
    await sharp(png).resize({ width: OUT_W }).webp({ quality: 82 }).toFile(join(OUT, `${shot.name}.webp`));
    console.log("✓", shot.name);
  }
} finally {
  try { ws?.close(); } catch {}
  chrome.kill();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
