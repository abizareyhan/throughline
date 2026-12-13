// Dialogue data shapes, an original sample scene and the Walk-mode scene player.
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Kbd } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";

// Type aliases (not interfaces) so they fit `useElementText()`. `i18n` = other content languages:
// node `{ id: { line } }`, choice `{ id: { text } }` (app/i18n/content.ts).
export type DialogueChoice = {
  id: string;
  text: string;
  targetId: string | null;
  i18n?: Record<string, { text?: string }> | null;
};

export type DialogueNode = {
  id: string;
  x: number;
  y: number;
  speaker: string;
  speakerCardId: string | null;
  speakerAppearanceId?: string | null;
  line: string;
  choices: DialogueChoice[];
  audioUrl?: string | null;
  audioName?: string | null;
  hidden?: boolean;
  i18n?: Record<string, { line?: string }> | null;
};

export interface SpeakerInfo {
  name: string;
  coverUrl: string | null;
}

/** Plays a line: attached audio if any, else the browser's speech synthesis. Returns a stop fn. */
export function playLine(node: Pick<DialogueNode, "line" | "audioUrl" | "speaker">, speakerName?: string) {
  if (typeof window === "undefined") return () => {};
  if (node.audioUrl) {
    const a = new Audio(node.audioUrl);
    void a.play().catch(() => {});
    return () => a.pause();
  }
  if (!("speechSynthesis" in window) || !node.line.trim()) return () => {};
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(node.line);
  const who = speakerName ?? node.speaker ?? "";
  let h = 0;
  for (const c of who) h = (h * 31 + c.charCodeAt(0)) % 997;
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
  if (voices.length) u.voice = voices[h % voices.length];
  u.pitch = 0.8 + (h % 5) * 0.1;
  u.rate = 0.98;
  window.speechSynthesis.speak(u);
  return () => window.speechSynthesis.cancel();
}

const END = "__end__";

/**
 * Scene player: speaker + line, numbered choices. Keys 1–9 choose, Enter continues,
 * Backspace goes back, R replays, Esc exits.
 */
export function WalkPlayer({
  nodes,
  startId,
  resolveSpeaker,
  onExit,
  compact,
  captureKeys = true,
  voiceDefault = false,
  className,
}: {
  nodes: Record<string, DialogueNode>;
  startId: string;
  resolveSpeaker: (node: DialogueNode) => SpeakerInfo;
  onExit?: () => void;
  compact?: boolean;
  captureKeys?: boolean;
  voiceDefault?: boolean;
  className?: string;
}) {
  const [history, setHistory] = useState<string[]>([startId]);
  const [voice, setVoice] = useState(voiceDefault);
  const [revealed, setRevealed] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const currentId = history[history.length - 1];
  const node = currentId === END ? null : nodes[currentId];
  const ended = !node;
  const choices = node?.choices ?? [];
  const line = node?.line || (node ? "…" : "");
  const speaker = node ? resolveSpeaker(node) : null;

  useEffect(() => setHistory([startId]), [startId]);

  // Typewriter reveal.
  useEffect(() => {
    setRevealed(0);
    if (!line) return;
    const id = setInterval(() => setRevealed((r) => (r >= line.length ? (clearInterval(id), r) : r + 2)), 18);
    return () => clearInterval(id);
  }, [currentId, line]);

  // Voice.
  useEffect(() => {
    if (!voice || !node) return;
    return playLine(node, speaker?.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice, currentId]);

  const done = revealed >= line.length;

  const choose = useCallback(
    (i: number) => {
      if (!node) return;
      if (!done) return setRevealed(line.length);
      if (choices.length === 0) return setHistory((h) => [...h, END]);
      const c = choices[i];
      if (!c) return;
      setHistory((h) => [...h, c.targetId && nodes[c.targetId] ? c.targetId : END]);
    },
    [node, done, choices, nodes, line.length],
  );
  const back = useCallback(() => setHistory((h) => (h.length > 1 ? h.slice(0, -1) : h)), []);
  const replay = useCallback(() => setHistory([startId]), [startId]);

  useEffect(() => {
    if (!captureKeys) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[1-9]$/.test(e.key)) {
        e.preventDefault();
        choose(Number(e.key) - 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (ended) replay();
        else if (choices.length <= 1) choose(0);
        else if (!done) setRevealed(line.length);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        back();
      } else if (e.key === "Escape" && onExit) {
        e.preventDefault();
        onExit();
      } else if (e.key.toLowerCase() === "r") {
        replay();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [captureKeys, choose, back, replay, onExit, ended, choices.length, done, line.length]);

  return (
    <div ref={rootRef} className={cn("relative flex h-full flex-col", className)}>
      <div className="flex items-center gap-2 px-4 pt-3 text-[11px] text-muted">
        <span className="font-mono tracking-wider uppercase">Walk</span>
        <span>·</span>
        <span>
          line {Math.max(1, history.filter((h) => h !== END).length)}
          {ended ? " · end" : ""}
        </span>
        <div className="flex-1" />
        <button onClick={() => setVoice(!voice)} className={cn("flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-white/10", voice && "text-accent")}>
          <Icon name={voice ? "volume-2" : "volume-x"} size={13} /> Voice
        </button>
        <button onClick={back} disabled={history.length < 2} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-white/10 disabled:opacity-40">
          <Icon name="undo-2" size={13} /> Back
        </button>
        <button onClick={replay} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-white/10">
          <Icon name="rotate-ccw" size={13} /> Replay
        </button>
        {onExit && (
          <button onClick={onExit} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-white/10">
            <Icon name="x" size={13} /> Exit
          </button>
        )}
      </div>

      <div className={cn("flex min-h-0 flex-1 flex-col justify-center overflow-y-auto scrollbar-thin", compact ? "px-4 py-3" : "px-6 py-8 sm:px-12")}>
        {node && speaker ? (
          <div key={currentId} className="mx-auto w-full max-w-2xl animate-fade-in">
            <div className="flex items-center gap-3">
              {speaker.coverUrl ? (
                <img src={speaker.coverUrl} alt="" className={cn("rounded-full border border-white/15 object-cover", compact ? "h-10 w-10" : "h-14 w-14")} />
              ) : (
                <span className={cn("grid place-items-center rounded-full border border-white/15 bg-white/10 font-semibold", compact ? "h-10 w-10 text-sm" : "h-14 w-14 text-lg")}>
                  {(speaker.name || "?").slice(0, 1).toUpperCase()}
                </span>
              )}
              <div>
                <div className={cn("font-heading font-semibold", compact ? "text-sm" : "text-base")}>{speaker.name || "Narrator"}</div>
                {node.audioUrl && <div className="text-[10px] text-muted">♪ voiced line</div>}
              </div>
            </div>
            <p
              onClick={() => setRevealed(line.length)}
              className={cn("mt-4 font-display leading-relaxed text-fg/95", compact ? "text-base" : "text-xl sm:text-2xl")}
            >
              {line.slice(0, revealed)}
              <span className="opacity-0">{line.slice(revealed)}</span>
            </p>
            <div className={cn("mt-6 space-y-1.5 transition", done ? "opacity-100" : "pointer-events-none opacity-0")}>
              {choices.length === 0 ? (
                <button onClick={() => choose(0)} className="flex w-full items-center gap-3 rounded-xl border border-line bg-white/[0.04] px-3 py-2 text-left text-sm hover:bg-white/10">
                  <Kbd>↵</Kbd> <span className="text-muted">End of this path</span>
                </button>
              ) : (
                choices.slice(0, 9).map((c, i) => (
                  <button
                    key={c.id}
                    onClick={() => choose(i)}
                    className="group flex w-full items-center gap-3 rounded-xl border border-line bg-white/[0.04] px-3 py-2 text-left text-sm transition hover:border-accent/50 hover:bg-white/10"
                  >
                    <Kbd className="group-hover:text-fg">{i + 1}</Kbd>
                    <span className="flex-1">{c.text || (choices.length === 1 ? "Continue" : `Option ${i + 1}`)}</span>
                    {!c.targetId && <span className="text-[10px] text-muted">ends</span>}
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-md text-center animate-fade-in">
            <Icon name="flag" size={22} className="mx-auto text-accent" />
            <p className="mt-3 font-display text-xl">The conversation ends here.</p>
            <div className="mt-5 flex justify-center gap-2">
              <button onClick={back} className="flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-xs hover:bg-white/10">
                <Kbd>⌫</Kbd> Back
              </button>
              <button onClick={replay} className="flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-neutral-900 hover:bg-white/90">
                <Icon name="rotate-ccw" size={13} /> Replay
              </button>
            </div>
          </div>
        )}
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-line/50 px-4 py-2 text-[11px] text-muted">
          <span>
            <Kbd>1</Kbd>–<Kbd>9</Kbd> choose
          </span>
          <span>
            <Kbd>↵</Kbd> continue
          </span>
          <span>
            <Kbd>⌫</Kbd> back
          </span>
          <span>
            <Kbd>R</Kbd> replay
          </span>
          {onExit && (
            <span>
              <Kbd>Esc</Kbd> exit
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** An original sample scene for the public tool page. */
export const SAMPLE_SCENE: { startId: string; nodes: Record<string, DialogueNode> } = {
  startId: "start",
  nodes: {
    start: {
      id: "start",
      x: 0,
      y: 0,
      speaker: "Orla, the bridgekeeper",
      speakerCardId: null,
      line: "Lanterns burn low this late. The toll after dark is a story — or two silver, if you've no tongue for tales.",
      choices: [
        { id: "a", text: "I'll pay the silver.", targetId: "pay" },
        { id: "b", text: "A story, then. Let me tell you about the drowned bell.", targetId: "story" },
        { id: "c", text: "And if I simply walk across?", targetId: "threat" },
      ],
    },
    pay: {
      id: "pay",
      x: 360,
      y: -200,
      speaker: "Orla, the bridgekeeper",
      speakerCardId: null,
      line: "Silver's cold comfort on a night like this. Mind the ninth plank — it remembers footsteps.",
      choices: [
        { id: "a", text: "Remembers them how?", targetId: "plank" },
        { id: "b", text: "Thank you. Good night.", targetId: "farewell" },
      ],
    },
    story: {
      id: "story",
      x: 360,
      y: 20,
      speaker: "Traveller",
      speakerCardId: null,
      line: "They say the bell of Wren's Hollow still rings under the river, every time someone tells a lie on this bridge.",
      choices: [{ id: "a", text: "", targetId: "story2" }],
    },
    story2: {
      id: "story2",
      x: 720,
      y: 20,
      speaker: "Orla, the bridgekeeper",
      speakerCardId: null,
      line: "Then you'd best be honest with me, hadn't you? A fair tale — fairer than most. Cross, and keep your silver.",
      choices: [
        { id: "a", text: "Have you ever heard it ring?", targetId: "bell" },
        { id: "b", text: "Thank you, keeper.", targetId: "farewell" },
      ],
    },
    threat: {
      id: "threat",
      x: 360,
      y: 240,
      speaker: "Orla, the bridgekeeper",
      speakerCardId: null,
      line: "Plenty have tried. The river keeps their lanterns now.",
      choices: [
        { id: "a", text: "…I'll pay.", targetId: "pay" },
        { id: "b", text: "Perhaps a story instead.", targetId: "story" },
      ],
    },
    plank: {
      id: "plank",
      x: 720,
      y: -220,
      speaker: "Orla, the bridgekeeper",
      speakerCardId: null,
      line: "It creaks in the voice of whoever crossed last. Tonight it will speak with yours.",
      choices: [{ id: "a", text: "", targetId: "farewell" }],
    },
    bell: {
      id: "bell",
      x: 1080,
      y: -40,
      speaker: "Orla, the bridgekeeper",
      speakerCardId: null,
      line: "Once. The night I told my brother I'd be home by spring.",
      choices: [],
    },
    farewell: {
      id: "farewell",
      x: 1080,
      y: 120,
      speaker: "Orla, the bridgekeeper",
      speakerCardId: null,
      line: "Walk softly. The far bank is closer than it looks.",
      choices: [],
    },
  },
};
