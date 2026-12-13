// Extensions sandbox runtime: builds the iframe document (SDK injected) and bridges postMessage calls.
import { useEffect, useRef } from "react";

/**
 * The SDK every extension gets as `window.tl`. Runs inside <iframe sandbox="allow-scripts">
 * (opaque origin: no cookies, no parent DOM, no same-origin fetch). Everything goes through
 * postMessage to the host, which answers from the live document / world.
 */
const SDK_SOURCE = String.raw`(function () {
  var pending = {}, seq = 0, readyCbs = [], dataCbs = [], state = null;
  function send(msg) { parent.postMessage(Object.assign({ __lf: 1 }, msg), "*"); }
  function call(type, payload) {
    return new Promise(function (resolve, reject) {
      var id = ++seq;
      pending[id] = { resolve: resolve, reject: reject };
      send({ id: id, type: type, payload: payload });
    });
  }
  window.addEventListener("message", function (e) {
    if (e.source !== parent) return;
    var m = e.data;
    if (!m || m.__lf !== 1) return;
    if (m.re) {
      var p = pending[m.re];
      if (!p) return;
      delete pending[m.re];
      if (m.error) p.reject(new Error(m.error)); else p.resolve(m.result);
      return;
    }
    if (m.type === "init") {
      state = m.payload || {};
      lf.data = state.data || {};
      lf.readOnly = !!state.readOnly;
      lf.context = state.context || {};
      readyCbs.splice(0).forEach(function (cb) { try { cb(state); } catch (err) { console.error(err); } });
    } else if (m.type === "data") {
      lf.data = m.payload || {};
      dataCbs.forEach(function (cb) { try { cb(lf.data); } catch (err) { console.error(err); } });
    }
  });
  var lf = (window.tl = {
    version: "1.0",
    data: {},
    readOnly: false,
    context: {},
    /** lf.ready(cb) or await lf.ready() → { data, readOnly, context } */
    ready: function (cb) {
      if (!cb) return new Promise(function (r) { lf.ready(r); });
      if (state) cb(state); else readyCbs.push(cb);
    },
    getData: function () { return call("getData"); },
    setData: function (obj) { return call("setData", obj); },
    patchData: function (obj) { return call("patchData", obj); },
    listCards: function (query) { return call("listCards", query || null); },
    getCard: function (id) { return call("getCard", id); },
    openCard: function (id) { return call("openCard", id); },
    toast: function (message) { return call("toast", String(message)); },
    onData: function (cb) {
      dataCbs.push(cb);
      return function () { dataCbs = dataCbs.filter(function (x) { return x !== cb; }); };
    },
  });
  function reportHeight() { send({ type: "resize", payload: Math.ceil(document.documentElement.scrollHeight) }); }
  window.addEventListener("load", function () {
    reportHeight();
    if (window.ResizeObserver) new ResizeObserver(reportHeight).observe(document.documentElement);
  });
  window.addEventListener("error", function (e) { send({ type: "error", payload: String(e.message || e) }); });
  send({ type: "hello" });
})();`;

export interface SandboxTheme {
  accent?: string;
  text?: string;
}

/** Wrap user code into a full HTML document with a CSP and the SDK. */
export function buildSrcdoc(code: string, theme: SandboxTheme = {}) {
  const csp =
    "default-src 'none'; script-src 'unsafe-inline' https:; style-src 'unsafe-inline' https:; img-src data: blob: https:; font-src data: https:; media-src data: blob: https:; connect-src 'none'; form-action 'none'";
  const head = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="viewport" content="width=device-width, initial-scale=1"><style>:root{color-scheme:dark;--tl-accent:${theme.accent ?? "#c4b5fd"};--tl-text:${theme.text ?? "#e8e6f0"}}html,body{background:transparent}</style><script>${SDK_SOURCE}</script>`;
  if (/<head[^>]*>/i.test(code)) return code.replace(/<head[^>]*>/i, (m) => `${m}${head}`);
  if (/<html[^>]*>/i.test(code)) return code.replace(/<html[^>]*>/i, (m) => `${m}<head>${head}</head>`);
  return `<!doctype html><html><head>${head}</head><body>${code}</body></html>`;
}

export interface CardInfo {
  id: string;
  title: string;
  type: string | null;
  kind: string;
  aliases: string[];
  coverUrl: string | null;
}

export interface BridgeHandlers {
  init: () => { data: Record<string, unknown>; readOnly: boolean; context: Record<string, unknown> };
  getData: () => Record<string, unknown>;
  setData: (obj: Record<string, unknown>) => void;
  patchData: (obj: Record<string, unknown>) => void;
  listCards: (query: string | null) => CardInfo[] | Promise<CardInfo[]>;
  getCard: (id: string) => Promise<unknown>;
  openCard?: (id: string) => void;
  toast?: (message: string) => void;
  onResize?: (height: number) => void;
  onError?: (message: string) => void;
}

const MAX_DATA_BYTES = 1024 * 1024;

/**
 * Listens to the iframe and answers SDK calls. Returns `push(data)` to notify the tool of
 * remote changes. Handlers are read through a ref so they can change every render.
 */
export function useSandboxBridge(iframe: React.RefObject<HTMLIFrameElement | null>, handlers: BridgeHandlers) {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    const post = (msg: Record<string, unknown>) => iframe.current?.contentWindow?.postMessage({ __lf: 1, ...msg }, "*");
    const onMessage = async (e: MessageEvent) => {
      if (!iframe.current || e.source !== iframe.current.contentWindow) return;
      const m = e.data;
      if (!m || m.__lf !== 1) return;
      const h = ref.current;
      if (m.type === "hello") return post({ type: "init", payload: h.init() });
      if (m.type === "resize") return h.onResize?.(Number(m.payload) || 0);
      if (m.type === "error") return h.onError?.(String(m.payload));
      if (!m.id) return;
      const reply = (result: unknown) => post({ re: m.id, result });
      const error = (message: string) => post({ re: m.id, error: message });
      try {
        switch (m.type) {
          case "getData":
            return reply(h.getData());
          case "setData":
          case "patchData": {
            if (h.init().readOnly) return error("This tool is read-only here");
            if (!m.payload || typeof m.payload !== "object" || Array.isArray(m.payload)) return error("setData expects an object");
            const size = JSON.stringify(m.payload).length;
            if (size > MAX_DATA_BYTES) return error("Tool data is limited to 1 MB");
            if (m.type === "setData") h.setData(m.payload);
            else h.patchData(m.payload);
            return reply(true);
          }
          case "listCards":
            return reply(await h.listCards(typeof m.payload === "string" ? m.payload : null));
          case "getCard":
            return reply(await h.getCard(String(m.payload)));
          case "openCard":
            h.openCard?.(String(m.payload));
            return reply(true);
          case "toast":
            h.toast?.(String(m.payload).slice(0, 200));
            return reply(true);
          default:
            return error(`Unknown call ${m.type}`);
        }
      } catch (err) {
        error((err as Error).message || "Failed");
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [iframe]);

  return {
    push: (data: Record<string, unknown>) => iframe.current?.contentWindow?.postMessage({ __lf: 1, type: "data", payload: data }, "*"),
    reinit: () => iframe.current?.contentWindow?.postMessage({ __lf: 1, type: "init", payload: ref.current.init() }, "*"),
  };
}

export const SDK_DOCS: Array<{ sig: string; text: string }> = [
  { sig: "lf.ready(cb) / await lf.ready()", text: "Runs once the host has sent the document. cb receives { data, readOnly, context }." },
  { sig: "lf.data", text: "The current tool data (a plain JSON object). Updated before onData callbacks run." },
  { sig: "await lf.getData()", text: "Fetches the latest data from the document." },
  { sig: "await lf.setData(obj)", text: "Replaces the document's data. Synced live to every collaborator; limited to 1 MB." },
  { sig: "await lf.patchData(obj)", text: "Shallow-merges keys into the data." },
  { sig: "lf.onData(cb)", text: "Called when someone else changes the data. Returns an unsubscribe function." },
  { sig: "await lf.listCards(query?)", text: "Cards in the world: [{ id, title, type, kind, aliases, coverUrl }]. Optional title filter." },
  { sig: "await lf.getCard(id)", text: "One document with { title, type, aliases, properties, text }." },
  { sig: "lf.openCard(id)", text: "Opens a card in the World Editor (no-op in previews)." },
  { sig: "lf.toast(message)", text: "Shows a small notification in Throughline." },
  { sig: "lf.readOnly", text: "true for viewers and embedded previews — hide editing UI." },
];
