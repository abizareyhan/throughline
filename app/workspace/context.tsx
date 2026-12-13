import { createContext, useCallback, useContext, useMemo } from "react";
import { useNavigate, useRevalidator } from "react-router";
import { toast } from "sonner";
import type { PropContext } from "~/lib/contexts";
import type { Epoch } from "~/lib/epochs";
import type { CalendarPreset, DocSummary, ThemeConfig, TypeSummary, WikiSettings, WorldPreferences } from "~/lib/types";

export interface WorkspaceTool {
  id: string;
  slug: string;
  name: string;
  icon: string;
  docKind: string | null;
  providesBlock: boolean;
  runtime: "builtin" | "sandbox";
}

export interface WorkspaceData {
  user: { id: string; username: string; email: string; avatarColor: string; plan: string; dyslexicFont: boolean };
  world: {
    id: string;
    name: string;
    slug: string;
    description: string;
    iconUrl: string | null;
    genres: string[];
    theme: ThemeConfig | null;
    themeId: string | null;
    preferences: WorldPreferences;
    wiki: WikiSettings;
    wikiPublishedAt: string | null;
    ownerId: string;
    calendarPresets: CalendarPreset[];
  };
  role: "owner" | "admin" | "editor" | "viewer";
  /** Session token used to authenticate the Hocuspocus provider. */
  token: string;
  collabUrl: string;
  types: TypeSummary[];
  docs: DocSummary[];
  folders: Array<{ id: string; parentId: string | null; name: string; sort: number; color?: string | null; defaultTypeId?: string | null }>;
  tools: WorkspaceTool[];
  relationshipTypes: Array<{ id: string; name: string; inverseName: string | null; icon: string; color: string; lineStyle: string }>;
  /** Temporal periods (manual order); use `useTemporal()` for the chronological index. */
  epochs: Epoch[];
  /** Property contexts (Public, Private…), manual order — app/lib/contexts.ts. */
  contexts: PropContext[];
  recentDocIds: string[];
  workspaceState: Record<string, unknown>;
}

// Kept on globalThis so a hot update of this module in dev doesn't orphan the provider.
const Ctx: React.Context<WorkspaceData | null> = ((globalThis as { __lfWorkspaceCtx?: React.Context<WorkspaceData | null> }).__lfWorkspaceCtx ??= createContext<WorkspaceData | null>(null));

export function WorkspaceProvider({ value, children }: { value: WorkspaceData; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const KIND_META: Record<string, { label: string; icon: string }> = {
  card: { label: "Card", icon: "file-text" },
  map: { label: "Map", icon: "map" },
  canvas: { label: "Canvas", icon: "layout-grid" },
  tree: { label: "Connections", icon: "network" },
  timeline: { label: "Timeline", icon: "chart-gantt" },
  graph: { label: "Graph view", icon: "waypoints" },
  dialogue: { label: "Dialogue", icon: "messages-square" },
  chat: { label: "Chat", icon: "message-circle" },
  soundscape: { label: "Soundscape", icon: "audio-lines" },
  tradeRoutes: { label: "Trade routes", icon: "ship" },
  note: { label: "Note", icon: "sticky-note" },
  tool: { label: "Extension document", icon: "puzzle" },
  draft: { label: "Draft", icon: "pen-line" },
};

export function useWorkspace() {
  const data = useContext(Ctx);
  if (!data) throw new Error("useWorkspace must be used inside the world workspace");
  const navigate = useNavigate();
  const revalidator = useRevalidator();

  const typeById = useMemo(() => new Map(data.types.map((t) => [t.id, t])), [data.types]);
  const docById = useMemo(() => new Map(data.docs.map((d) => [d.id, d])), [data.docs]);

  const rootType = useCallback(
    (typeId: string | null | undefined) => {
      let t = typeId ? typeById.get(typeId) : undefined;
      while (t?.parentId) t = typeById.get(t.parentId);
      return t ?? null;
    },
    [typeById],
  );

  const docIcon = useCallback(
    (d: Pick<DocSummary, "kind" | "typeId" | "icon">) => {
      if (d.icon) return d.icon;
      if (d.kind === "card") return (d.typeId && typeById.get(d.typeId)?.icon) || "file-text";
      return KIND_META[d.kind]?.icon ?? "file";
    },
    [typeById],
  );

  const docColor = useCallback(
    (d: Pick<DocSummary, "kind" | "typeId">) => (d.kind === "card" && d.typeId ? typeById.get(d.typeId)?.color ?? rootType(d.typeId)?.color : undefined) ?? "#a1a1aa",
    [typeById, rootType],
  );

  const base = `/worlds/${data.world.id}`;
  const docHref = useCallback((id: string) => `${base}/editor/${id}`, [base]);

  const api = useCallback(
    async <T = any,>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> => {
      const res = await fetch(`/api/worlds/${data.world.id}/${path}`, {
        method: init.method ?? (init.body || init.form ? "POST" : "GET"),
        headers: init.body ? { "content-type": "application/json" } : undefined,
        body: init.form ?? (init.body ? JSON.stringify(init.body) : undefined),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = (json as any)?.error ?? `Request failed (${res.status})`;
        toast.error(msg);
        throw new Error(msg);
      }
      return json as T;
    },
    [data.world.id],
  );

  const createDoc = useCallback(
    async (
      kind: string,
      opts: { typeId?: string | null; title?: string; folderId?: string | null; parentId?: string | null; toolId?: string | null; open?: boolean; content?: unknown; meta?: unknown } = {},
    ) => {
      const { id } = await api<{ id: string }>("docs", { body: { intent: "create", kind, ...opts } });
      revalidator.revalidate();
      if (opts.open !== false) navigate(docHref(id));
      return id;
    },
    [api, docHref, navigate, revalidator],
  );

  const updateDoc = useCallback(
    async (id: string, patch: Record<string, unknown>) => {
      await api("docs", { method: "PATCH", body: { id, ...patch } });
      revalidator.revalidate();
    },
    [api, revalidator],
  );

  return {
    ...data,
    base,
    canEdit: data.role !== "viewer",
    typeById,
    docById,
    rootType,
    docIcon,
    docColor,
    docHref,
    api,
    createDoc,
    updateDoc,
    revalidate: () => revalidator.revalidate(),
  };
}

export type Workspace = ReturnType<typeof useWorkspace>;
