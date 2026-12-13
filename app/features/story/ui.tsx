// Shared state of the interactive-story workspace (flow model, cards, selection, issues, presence).
import { createContext, useContext } from "react";
import type { PresenceState } from "~/collab/client";
import type { Mutate } from "~/features/manuscript/hooks";
import type { StoryDetail } from "~/features/manuscript/types";
import type { DescribeCtx } from "./describe";
import type { Flow } from "./model";
import type { CardSnap } from "./types";
import type { Issue } from "./validate";

export type FlowView = "map" | "write" | "play";
export type InspectorTab = "scene" | "variables" | "issues";

export interface FlowUI {
  flow: Flow;
  cards: Record<string, CardSnap>;
  reloadCards: () => void;
  story: StoryDetail;
  mutate: Mutate;
  selected: string | null;
  focusChoice: string | null;
  select: (sceneId: string | null, opts?: { view?: FlowView; choiceId?: string | null; tab?: InspectorTab }) => void;
  view: FlowView;
  setView: (v: FlowView) => void;
  tab: InspectorTab;
  setTab: (t: InspectorTab) => void;
  chapterFilter: string | null;
  setChapterFilter: (id: string | null) => void;
  chapterColor: (chapterId: string | null) => string;
  issues: Issue[];
  /** Other collaborators (awareness), each with the `scene` they are looking at. */
  others: PresenceState[];
  /** Playtest: start from this scene (null = the story's start). */
  playFrom: (sceneId: string | null) => void;
  playStart: string | null;
  /** Playtest: the scene the playtest is currently in (highlighted on the map). */
  playScene: string | null;
  setPlayScene: (sceneId: string | null) => void;
  describe: DescribeCtx;
}

const Ctx = createContext<FlowUI | null>(null);
export const FlowUIProvider = Ctx.Provider;

export function useFlowUI() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFlowUI must be used inside the interactive story workspace");
  return v;
}
