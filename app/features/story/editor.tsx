// Scene writing: collaborative TipTap (Manuscript look) on the scene's own fragment, with {{variable}} tokens
// and "conditional sections" whose text only shows when a condition holds.
import { Extension } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { EditorContent, NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type Editor, type NodeViewProps } from "@tiptap/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownSeparator, DropdownTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { UntranslatedOverlay, copyFragment, useFragmentFilled } from "~/features/card/translation";
import { SelectionBubble } from "~/features/manuscript/editor/SelectionBubble";
import { useManuscriptEditor } from "~/features/manuscript/editor/useManuscriptEditor";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { CardSelect, ConditionBuilder, PropSelect, SceneSelect, fieldCls } from "./builders";
import { describeGroup } from "./describe";
import { TOKEN_RE, makeContext } from "./engine";
import { ENDING_META, plainText } from "./model";
import { EMPTY_COND, StoryCondition, sceneField } from "./schema";
import type { ConditionGroup } from "./types";
import { useFlowUI } from "./ui";
import { useFlowText } from "./useFlowText";
import { tokenKnown } from "./validate";

// ─── Editor extensions (client) ─────────────────────────────────────────────

function ConditionView({ node, updateAttributes, editor, getPos }: NodeViewProps) {
  const ui = useFlowUI();
  const cond = (node.attrs.cond ?? EMPTY_COND) as ConditionGroup;
  const summary = describeGroup(ui.describe, cond);
  const ro = !editor.isEditable;
  const t = useT();
  const unwrap = () => {
    const pos = typeof getPos === "function" ? getPos() : null;
    if (pos == null) return;
    editor
      .chain()
      .focus()
      .command(({ tr }) => {
        tr.replaceWith(pos, pos + node.nodeSize, node.content);
        return true;
      })
      .run();
  };
  return (
    <NodeViewWrapper as="section" className="sf-cond" data-story-condition="">
      <div className="sf-cond-head" contentEditable={false}>
        <Icon name="split" size={12} />
        <span className="min-w-0 flex-1 truncate">
          {t("story.cond.onlyIf")} <b className="font-medium">{summary || t("story.cond.always")}</b>
        </span>
        {!ro && (
          <>
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className="rounded px-1.5 py-0.5 hover:bg-white/10">
                  {t("story.cond.edit")}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[440px] p-3" onOpenAutoFocus={(e) => e.preventDefault()}>
                <div className="mb-2 text-xs text-muted">{t("story.cond.when")}</div>
                <ConditionBuilder value={cond} onChange={(c) => updateAttributes({ cond: c ?? EMPTY_COND })} />
              </PopoverContent>
            </Popover>
            <Tooltip content={t("story.cond.removeHint")}>
              <button type="button" aria-label={t("story.cond.remove")} onClick={unwrap} className="rounded px-1 py-0.5 hover:bg-white/10">
                <Icon name="x" size={12} />
              </button>
            </Tooltip>
          </>
        )}
      </div>
      <NodeViewContent className="sf-cond-body" />
    </NodeViewWrapper>
  );
}

export const StoryConditionEditor = StoryCondition.extend({
  addNodeView() {
    return ReactNodeViewRenderer(ConditionView);
  },
});

export const tokenKey = new PluginKey("storyTokens");

/** Highlights {{tokens}}; unknown names are marked so authors spot typos. */
export const StoryTokens = Extension.create<{ isKnown: (token: string) => boolean }>({
  name: "storyTokens",
  addOptions() {
    return { isKnown: () => true };
  },
  addProseMirrorPlugins() {
    const opts = this.options;
    return [
      new Plugin({
        key: tokenKey,
        props: {
          decorations(state) {
            const decos: Decoration[] = [];
            state.doc.descendants((node, pos) => {
              if (!node.isText || !node.text?.includes("{{")) return;
              for (const m of node.text.matchAll(TOKEN_RE)) {
                const from = pos + (m.index ?? 0);
                decos.push(Decoration.inline(from, from + m[0].length, { class: opts.isKnown(m[1]) ? "sf-token" : "sf-token sf-token-bad" }));
              }
            });
            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});

// ─── Scene editor ───────────────────────────────────────────────────────────

export function orderedScenes(ui: ReturnType<typeof useFlowUI>) {
  const order = new Map(ui.story.chapters.map((c, i) => [c.id, i]));
  return [...ui.flow.scenes.items].sort((a, b) => (order.get(a.chapterId ?? "") ?? 999) - (order.get(b.chapterId ?? "") ?? 999) || a.x - b.x || a.y - b.y);
}

export function SceneEditor() {
  const ui = useFlowUI();
  const t = useT();
  const s = ui.selected ? ui.flow.scenes.byId[ui.selected] : null;
  if (!s || !ui.flow.collab)
    return (
      <div className="grid h-full place-items-center p-6 text-center text-sm text-muted">
        <div>
          <Icon name="pen-line" size={22} className="mx-auto mb-2 text-accent" />
          {t("story.write.pick")}
        </div>
      </div>
    );
  return <SceneEditorInner key={s.id} sceneId={s.id} />;
}

function SceneEditorInner({ sceneId }: { sceneId: string }) {
  const ui = useFlowUI();
  const t = useT();
  const et = useFlowText();
  const collab = ui.flow.collab!;
  const s = ui.flow.scenes.byId[sceneId];
  const ro = ui.flow.readOnly;
  const pageRef = useRef<HTMLDivElement>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  // Content language: a translation is the fragment `scene:<id>@<lang>` next to the default `scene:<id>`.
  const source = sceneField(sceneId);
  const field = et.translating ? `${source}@${et.lang}` : source;
  const sourceFilled = useFragmentFilled(collab, source);
  const filled = useFragmentFilled(collab, field);
  const showSource = et.translating && sourceFilled && !filled;

  const list = orderedScenes(ui);
  const i = list.findIndex((x) => x.id === sceneId);
  const chapter = ui.story.chapters.find((c) => c.id === s?.chapterId);
  if (!s) return null;
  const chapterTitle = chapter ? (et.translating && chapter.i18n?.[et.lang]?.title) || chapter.title : t("story.noChapter");

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line/60 px-2">
        <Tooltip content={t("story.write.prev")}>
          <button type="button" aria-label={t("story.write.prev")} disabled={i <= 0} onClick={() => ui.select(list[i - 1].id)} className="grid h-7 w-7 place-items-center rounded-lg text-fg/70 hover:bg-white/10 disabled:opacity-30">
            <Icon name="chevron-left" size={15} />
          </button>
        </Tooltip>
        <Tooltip content={t("story.write.next")}>
          <button type="button" aria-label={t("story.write.next")} disabled={i < 0 || i >= list.length - 1} onClick={() => ui.select(list[i + 1].id)} className="grid h-7 w-7 place-items-center rounded-lg text-fg/70 hover:bg-white/10 disabled:opacity-30">
            <Icon name="chevron-right" size={15} />
          </button>
        </Tooltip>
        <span className="mx-1 flex min-w-0 items-center gap-1.5 truncate text-[11px] text-muted">
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ui.chapterColor(s.chapterId) }} />
          {t("story.write.position", { chapter: chapterTitle, n: i + 1, count: list.length })}
        </span>
        <div className="flex-1" />
        {!ro && editor && !showSource && <InsertMenu editor={editor} />}
        <Tooltip content={t("story.write.playFromHint")}>
          <button type="button" onClick={() => ui.playFrom(sceneId)} className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs whitespace-nowrap text-fg/80 hover:bg-white/10">
            <Icon name="play" size={13} /> <span className="max-xl:hidden">{t("story.write.playFrom")}</span>
          </button>
        </Tooltip>
      </div>
      <div className="relative min-h-0 flex-1 overflow-y-auto scrollbar-thin" data-manuscript-scroll>
        <div className="mx-auto w-full max-w-[46rem] px-6 pt-8 pb-28" ref={pageRef} lang={et.lang}>
          <input
            aria-label={t("story.write.titleLabel")}
            value={et.value(s, "title")}
            readOnly={ro}
            onChange={(e) => ui.flow.scenes.update(sceneId, et.patch(s, "title", e.target.value))}
            placeholder={et.placeholder(s, "title", t("story.write.titlePh"))}
            maxLength={120}
            className="font-display mb-1 w-full bg-transparent text-[1.9rem] leading-tight font-medium text-fg outline-none placeholder:text-muted/60"
          />
          <p className="mb-6 text-[11px] text-muted">{t("story.write.titleHint")}</p>
          {showSource ? (
            // Untranslated scene: the source greyed out + "Translate" (copies it, conditional sections included).
            <UntranslatedOverlay readOnly={ro} onTranslate={() => copyFragment(collab, source, field)}>
              <div lang={et.defaultLang}>
                <SceneText key={`source:${sceneId}`} field={source} readOnly />
              </div>
            </UntranslatedOverlay>
          ) : (
            <SceneText key={field} field={field} readOnly={ro} lang={et.translating ? et.lang : null} onEditor={setEditor} />
          )}
          {editor && !ro && !showSource && <SelectionBubble editor={editor} container={pageRef} />}
          <ChoicesFooter sceneId={sceneId} />
        </div>
      </div>
    </div>
  );
}

/** The collaborative scene text on one fragment (`scene:<id>`, or its `@<lang>` translation). */
function SceneText({ field, readOnly, lang, onEditor }: { field: string; readOnly: boolean; lang?: string | null; onEditor?: (e: Editor | null) => void }) {
  const ui = useFlowUI();
  const ws = useWorkspace();
  const t = useT();
  const et = useFlowText();
  const known = useRef<(t: string) => boolean>(() => true);
  const ctx = useMemo(() => makeContext(ui.flow.graph, ui.cards), [ui.flow.graph, ui.cards]);
  known.current = (tk) => tokenKnown(ctx, tk);
  const extensions = useMemo(() => [StoryConditionEditor, StoryTokens.configure({ isKnown: (tk: string) => known.current(tk) })], []);
  const editor = useManuscriptEditor({
    collab: ui.flow.collab!,
    readOnly,
    field,
    extensions,
    highlight: !readOnly,
    placeholder: readOnly ? "" : lang ? t("story.write.translatePh", { language: et.name(lang) }) : t("story.write.placeholder", { token: "{{Name}}" }),
    onOpenCard: (id) => window.open(ws.docHref(id), "_blank"),
  });
  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(tokenKey, true));
  }, [editor, ctx]);
  const report = useRef(onEditor);
  report.current = onEditor;
  useEffect(() => {
    report.current?.(editor);
    return () => report.current?.(null);
  }, [editor]);
  return <EditorContent editor={editor} className={readOnly && !onEditor ? undefined : "[&_.ProseMirror]:min-h-[36vh]"} />;
}

function InsertMenu({ editor }: { editor: Editor }) {
  const ui = useFlowUI();
  const t = useT();
  const et = useFlowText();
  const [cardId, setCardId] = useState<string | null>(null);
  const [propId, setPropId] = useState<string | null>(null);
  const vars = [...ui.flow.variables.items].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const insert = (text: string) => editor.chain().focus().insertContent(text).run();
  const conditional = () => {
    if (!editor.chain().focus().wrapIn("storyCondition", { cond: EMPTY_COND }).run())
      editor.chain().focus().insertContent({ type: "storyCondition", attrs: { cond: EMPTY_COND }, content: [{ type: "paragraph" }] }).run();
  };
  const card = cardId ? ui.cards[cardId] : null;
  return (
    <>
      <DropdownMenu>
        <DropdownTrigger asChild>
          <button type="button" className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs whitespace-nowrap text-fg/80 hover:bg-white/10">
            <Icon name="braces" size={13} /> <span className="max-lg:hidden">{t("story.insert.variable")}</span>
          </button>
        </DropdownTrigger>
        <DropdownContent align="end" className="max-h-80 w-60 overflow-y-auto">
          <DropdownLabel>{t("story.insert.label")}</DropdownLabel>
          {vars.map((v) => (
            // Inserts the name in the language being written ({{tokens}} resolve in every language).
            <DropdownItem key={v.id} icon={v.bind ? "link" : "variable"} onSelect={() => insert(`{{${et.text(v, "name")}}}`)}>
              {et.text(v, "name")}
            </DropdownItem>
          ))}
          {!vars.length && <div className="px-2 py-1.5 text-xs text-muted">{t("story.insert.noVars")}</div>}
          <DropdownSeparator />
          <div className="space-y-1.5 p-1.5" onKeyDown={(e) => e.stopPropagation()}>
            <div className="text-[11px] text-muted">{t("story.insert.orProp")}</div>
            <CardSelect value={cardId} onChange={(id) => (setCardId(id), setPropId(null))} className="w-full" />
            <PropSelect cardId={cardId} value={propId} onChange={setPropId} className="w-full" />
            <button
              type="button"
              disabled={!card || !propId}
              onClick={() => card && propId && insert(`{{${card.title}.${card.properties.find((p) => p.id === propId)?.name}}}`)}
              className={cn(fieldCls, "w-full bg-white/10 hover:bg-white/15")}
            >
              {t("story.insert.insert")}
            </button>
          </div>
        </DropdownContent>
      </DropdownMenu>
      <Tooltip content={t("story.insert.condHint")}>
        <button type="button" onClick={conditional} className="flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs whitespace-nowrap text-fg/80 hover:bg-white/10">
          <Icon name="split" size={13} /> <span className="max-lg:hidden">{t("story.insert.cond")}</span>
        </button>
      </Tooltip>
    </>
  );
}

const KIND_META: Record<string, { icon: string; label: string; color: string }> = {
  choice: { icon: "corner-down-right", label: "Choice", color: "text-accent" },
  check: { icon: "dices", label: "Stat check", color: "text-amber-300" },
  input: { icon: "text-cursor-input", label: "Reader input", color: "text-cyan-300" },
  auto: { icon: "git-fork", label: "Redirect", color: "text-slate-300" },
};
export const CHOICE_KIND_META = KIND_META;

function ChoicesFooter({ sceneId }: { sceneId: string }) {
  const ui = useFlowUI();
  const t = useT();
  const et = useFlowText();
  const s = ui.flow.scenes.byId[sceneId];
  const choices = ui.flow.choicesOf(sceneId);
  const ro = ui.flow.readOnly;
  if (!s) return null;
  const ending = s.ending ? ENDING_META[s.ending.kind] : null;
  const endingTitle = (et.translating && s.i18n?.[et.lang]?.endingTitle) || s.ending?.title || et.text(s, "title");
  return (
    <div className="mt-10 rounded-2xl border border-line/70 bg-white/[0.02] p-3">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-medium tracking-wide text-muted uppercase">
        <Icon name="signpost" size={13} /> {t("story.write.then")}
        <div className="flex-1" />
        {!ro && (
          <button type="button" onClick={() => ui.select(sceneId, { tab: "scene", choiceId: ui.flow.addChoice(sceneId, { label: "" }) })} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 normal-case hover:bg-white/10">
            <Icon name="plus" size={12} /> {t("story.write.addChoice")}
          </button>
        )}
      </div>
      {ending && s.ending?.kind !== "continue" && (
        <div className="mb-2 flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm" style={{ color: ending.color, background: `${ending.color}14` }}>
          <Icon name={ending.icon} size={14} /> {t.dyn(`play.ending.${s.ending!.kind}`, undefined, ending.label)}: {endingTitle}
        </div>
      )}
      {!choices.length && !ending && <p className="px-1 py-2 text-sm text-muted">{t("story.write.nowhere")}</p>}
      <ul className="space-y-1">
        {choices.map((c) => {
          const m = KIND_META[c.kind];
          const ph = c.kind === "auto" ? t("story.write.redirectPh") : t("story.choice.labelPh");
          return (
            <li key={c.id} className="flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-white/[0.03]">
              <Icon name={m.icon} size={13} className={cn("shrink-0", m.color)} />
              <input
                value={et.value(c, "label")}
                readOnly={ro}
                onChange={(e) => ui.flow.choices.update(c.id, et.patch(c, "label", e.target.value))}
                placeholder={et.placeholder(c, "label", ph) || ph}
                aria-label={t("story.choice.label")}
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted/60"
              />
              {c.conditions?.items?.length ? (
                <Tooltip content={describeGroup(ui.describe, c.conditions)}>
                  <Icon name="lock" size={12} className="shrink-0 text-muted" />
                </Tooltip>
              ) : null}
              <SceneSelect value={c.target} onChange={(x) => ui.flow.choices.update(c.id, { target: x })} disabled={ro} className="w-40" placeholder={t("story.write.leadsTo")} />
              <Tooltip content={t("story.write.moreHint")}>
                <button type="button" aria-label={t("story.write.editChoice")} onClick={() => ui.select(sceneId, { tab: "scene", choiceId: c.id })} className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                  <Icon name="sliders-horizontal" size={13} />
                </button>
              </Tooltip>
            </li>
          );
        })}
      </ul>
      {choices.length > 0 && (
        <p className="mt-2 px-1 text-[11px] text-muted">
          {plainText(ui.flow.graph.texts[sceneId]).trim() ? "" : `${t("story.write.tipFirst")} `}
          {t("story.write.buttonsHint")}
        </p>
      )}
    </div>
  );
}
