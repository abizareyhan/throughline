// The block catalog behind the / menu: what a page can hold besides text.
import type { TFunction } from "~/i18n/react";
import { KIND_META } from "~/workspace/context";

export interface BlockInsert {
  kind: "text" | "media" | "gallery" | "map" | "canvas" | "timeline" | "tree" | "note" | "tool" | "doc";
  tool?: string;
}

export type ToolBlockRef = { slug: string; name: string; icon: string };

export interface BlockOption {
  id: string;
  insert: BlockInsert;
  icon: string;
  title: string;
  subtitle: string;
  group: string;
}

const EMBEDS = ["map", "canvas", "timeline", "tree", "note"] as const;

/**
 * Every block a page can hold besides formatted text, grouped (Basic · Embed · Tools) for the / menu.
 */
export function blockCatalog(tr: TFunction, kindLabel: (kind: string) => string, toolBlocks: ToolBlockRef[]): BlockOption[] {
  const basic = tr("card.blocks.group.basic");
  const embed = tr("card.blocks.group.embed");
  const tools = tr("card.blocks.group.tools");
  const sub = (id: string, fallback: string) => tr.dyn(`card.cmd.${id}.sub`, undefined, fallback);
  return [
    { id: "b-media", insert: { kind: "media" }, icon: "image", title: tr("card.blocks.media"), subtitle: sub("b-media", ""), group: basic },
    { id: "b-gallery", insert: { kind: "gallery" }, icon: "images", title: tr("card.blocks.gallery"), subtitle: sub("b-gallery", ""), group: basic },
    ...EMBEDS.map((k) => ({ id: `b-${k}`, insert: { kind: k }, icon: KIND_META[k].icon, title: kindLabel(k), subtitle: sub(`b-${k}`, ""), group: embed })),
    { id: "b-doc", insert: { kind: "doc" }, icon: "file-symlink", title: tr.dyn("card.blocks.document", undefined, "Document"), subtitle: sub("b-doc", ""), group: embed },
    ...toolBlocks.map((t) => ({ id: `t-${t.slug}`, insert: { kind: "tool" as const, tool: t.slug }, icon: t.icon, title: t.name, subtitle: tr("card.text.toolBlock"), group: tools })),
  ];
}
