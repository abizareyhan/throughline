import { useYMapValue } from "~/collab/client";
import { cn } from "~/components/ui/cn";
import type { DocEditorProps } from "~/workspace/editor-types";
import { useContentWidth } from "~/workspace/contentWidth";
import { useT } from "~/i18n/react";
import { TextBlock } from "./TextBlock";
import { TranslationBar, UntranslatedOverlay, useEditorLang, useFragmentFilled, useStartTranslation } from "./translation";
import { useSidebarSync } from "./useSidebarSync";

/** Page features for the note body: media, galleries, tools, embeds and the block handle. */
const NOTE_BLOCKS = {};

/** Notes (and Manuscript drafts opened standalone): a title and one collaborative rich-text body. */
export default function NoteEditor({ doc, collab, embedded, readOnly }: DocEditorProps) {
  useSidebarSync(collab);
  const t = useT();
  const [title, setTitle] = useYMapValue<string>(collab.meta, "title", doc.title);
  // Content translation: title@<lang> and body@<lang> next to the default-language fields.
  const L = useEditorLang();
  const [trTitle, setTrTitle] = useYMapValue<string>(collab.meta, `title@${L.lang}`, "");
  const field = L.translating ? `body@${L.lang}` : "body";
  const sourceFilled = useFragmentFilled(collab, "body");
  const filled = useFragmentFilled(collab, field);
  const start = useStartTranslation(collab);
  const placeholder = t("card.note.bodyPlaceholder");
  const { maxWidthClass } = useContentWidth();
  return (
    <div className="@container h-full overflow-y-auto scrollbar-thin" lang={L.lang}>
      <div className={cn("mx-auto", maxWidthClass, embedded ? "px-4 py-3 @md:px-12" : "px-8 pt-8 pb-24 @md:px-12")}>
        {L.translating && !embedded && <TranslationBar noteState={sourceFilled ? filled : null} titleMissing={!!title.trim() && !trTitle.trim()} readOnly={readOnly} />}
        {!embedded && (
          <input
            value={L.translating ? trTitle : title}
            readOnly={readOnly}
            onChange={(e) => (L.translating ? setTrTitle : setTitle)(e.target.value)}
            placeholder={L.translating && title ? title : t("card.note.untitled")}
            aria-label={t("card.note.titleLabel")}
            className="font-heading mb-4 w-full bg-transparent text-[24px] font-bold outline-none placeholder:text-muted/50"
          />
        )}
        {L.translating && sourceFilled && !filled ? (
          <UntranslatedOverlay readOnly={readOnly} onTranslate={() => start("body")}>
            <TextBlock key="body:source" collab={collab} field="body" readOnly blocks={NOTE_BLOCKS} className="tl-page" />
          </UntranslatedOverlay>
        ) : (
          <TextBlock key={field} collab={collab} field={field} readOnly={readOnly} placeholder={placeholder} blocks={NOTE_BLOCKS} className="tl-page min-h-40" />
        )}
      </div>
    </div>
  );
}
