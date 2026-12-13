import { useState } from "react";
import { useYMapValue } from "~/collab/client";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { usePanels } from "~/workspace/panels";
import WorldGraph, { DEFAULT_GRAPH_FILTERS, DEFAULT_GRAPH_SETTINGS, type GraphFilters, type GraphSettings } from "./WorldGraph";

/** A saved graph view: filters + settings live in the document (collab plain keys). */
export default function GraphDocEditor({ doc, collab, embedded, readOnly }: DocEditorProps) {
  const ws = useWorkspace();
  const panels = usePanels();
  const [storedFilters, setStoredFilters] = useYMapValue<GraphFilters | null>(collab.data, "filters", null);
  const [storedSettings, setStoredSettings] = useYMapValue<GraphSettings | null>(collab.data, "settings", null);
  // Viewers can still explore; their tweaks stay local.
  const [localFilters, setLocalFilters] = useState<GraphFilters | null>(null);
  const [localSettings, setLocalSettings] = useState<GraphSettings | null>(null);

  const filters = { ...DEFAULT_GRAPH_FILTERS, ...(storedFilters ?? {}), ...(localFilters ?? {}) };
  const settings = {
    ...DEFAULT_GRAPH_SETTINGS,
    trees: ws.world.preferences?.graphIncludeTrees ?? true,
    placements: ws.world.preferences?.graphIncludePlacements ?? false,
    ...(storedSettings ?? {}),
    ...(localSettings ?? {}),
  };

  return (
    <div className="h-full">
      <WorldGraph
        worldId={ws.world.id}
        storageKey={doc.id}
        compact={embedded}
        filters={filters}
        settings={settings}
        onFiltersChange={readOnly ? setLocalFilters : setStoredFilters}
        onSettingsChange={readOnly ? setLocalSettings : setStoredSettings}
        onOpen={(id) => panels.open(id)}
      />
    </div>
  );
}
