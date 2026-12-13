// Layered ("Sugiyama") graph layout for node-link editors (dialogue, story scene map…), via dagre.
// Isomorphic and pure: give it node sizes and edges, get top-left positions back.
//  - cycles are broken by a DFS from the start node, so the start is always the first rank and
//    edges that loop back are reported as `backEdges` (draw them differently)
//  - edges are inserted in the given order, which keeps a node's choices together and in order
//  - optional clusters (`parent`) keep groups such as chapters in one contiguous box
import dagre from "@dagrejs/dagre";

export interface LayoutNode {
  id: string;
  width: number;
  height: number;
  /** Cluster id (e.g. a chapter) — nodes with the same parent are kept together. */
  parent?: string | null;
}

export interface LayoutEdge {
  source: string;
  target: string;
}

export interface LayoutOptions {
  direction?: "LR" | "TB";
  /** Gap between nodes in the same rank. */
  nodeSep?: number;
  /** Gap between ranks. */
  rankSep?: number;
  startId?: string | null;
}

export const edgeKey = (source: string, target: string) => `${source}>${target}`;

/** Edges that point back to an ancestor (DFS from the start node, then any remaining roots in order). */
export function findBackEdges(nodeIds: string[], edges: LayoutEdge[], startId?: string | null): Set<string> {
  const out = new Map<string, string[]>();
  for (const id of nodeIds) out.set(id, []);
  for (const e of edges) if (out.has(e.source) && out.has(e.target)) out.get(e.source)!.push(e.target);
  const state = new Map<string, 1 | 2>(); // 1 = on the stack, 2 = done
  const back = new Set<string>();
  const visit = (root: string) => {
    // Iterative DFS (stories can be long; avoid deep recursion).
    const stack: Array<{ id: string; i: number }> = [{ id: root, i: 0 }];
    state.set(root, 1);
    while (stack.length) {
      const top = stack[stack.length - 1];
      const next = out.get(top.id)![top.i++];
      if (next === undefined) {
        state.set(top.id, 2);
        stack.pop();
        continue;
      }
      const s = state.get(next);
      if (s === 1) back.add(edgeKey(top.id, next));
      else if (!s) {
        state.set(next, 1);
        stack.push({ id: next, i: 0 });
      }
    }
  };
  const incoming = new Set(edges.map((e) => e.target));
  const order = [...(startId && out.has(startId) ? [startId] : []), ...nodeIds.filter((id) => !incoming.has(id)), ...nodeIds];
  for (const id of order) if (!state.has(id)) visit(id);
  return back;
}

/** Minimal fallback: longest-path depth over forward edges, one column (or row) per depth. */
function columnsByDepth(nodes: LayoutNode[], edges: LayoutEdge[], backEdges: Set<string>, direction: "LR" | "TB", startId?: string | null) {
  const depth = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  const fwd = edges.filter((e) => !backEdges.has(edgeKey(e.source, e.target)));
  for (let pass = 0; pass < nodes.length; pass++) {
    let changed = false;
    for (const e of fwd) if (depth.get(e.target)! < depth.get(e.source)! + 1) (depth.set(e.target, depth.get(e.source)! + 1), (changed = true));
    if (!changed) break;
  }
  if (startId && depth.has(startId)) depth.set(startId, 0);
  const cols = new Map<number, LayoutNode[]>();
  for (const n of nodes) cols.set(depth.get(n.id)!, [...(cols.get(depth.get(n.id)!) ?? []), n]);
  const out: Record<string, { x: number; y: number }> = {};
  let main = 0;
  for (const d of [...cols.keys()].sort((a, b) => a - b)) {
    const list = cols.get(d)!;
    let cross = 0;
    for (const n of list) {
      out[n.id] = direction === "LR" ? { x: main, y: cross } : { x: cross, y: main };
      cross += (direction === "LR" ? n.height : n.width) + 40;
    }
    main += Math.max(...list.map((n) => (direction === "LR" ? n.width : n.height))) + 110;
  }
  return out;
}

export function layeredLayout(nodes: LayoutNode[], edges: LayoutEdge[], opts: LayoutOptions = {}): { positions: Record<string, { x: number; y: number }>; backEdges: Set<string> } {
  const direction = opts.direction ?? "LR";
  const ids = new Set(nodes.map((n) => n.id));
  const valid = edges.filter((e) => ids.has(e.source) && ids.has(e.target) && e.source !== e.target);
  const backEdges = findBackEdges(
    nodes.map((n) => n.id),
    valid,
    opts.startId,
  );
  const clusters = new Set(nodes.map((n) => n.parent).filter((p): p is string => !!p));

  const g = new dagre.graphlib.Graph({ compound: clusters.size > 0, multigraph: true });
  g.setGraph({
    rankdir: direction,
    nodesep: opts.nodeSep ?? (direction === "LR" ? 36 : 56),
    ranksep: opts.rankSep ?? (direction === "LR" ? 110 : 90),
    edgesep: 18,
    marginx: 24,
    marginy: 24,
    ranker: "network-simplex",
  });
  g.setDefaultEdgeLabel(() => ({}));
  for (const c of clusters) g.setNode(`cluster:${c}`, { label: c, paddingTop: 40, paddingBottom: 24, paddingLeft: 24, paddingRight: 24 });
  for (const n of nodes) {
    g.setNode(n.id, { width: Math.max(1, n.width), height: Math.max(1, n.height) });
    if (n.parent) g.setParent(n.id, `cluster:${n.parent}`);
  }
  valid.forEach((e, i) => {
    const isBack = backEdges.has(edgeKey(e.source, e.target));
    // Back edges are laid out reversed so ranks follow the story's forward direction.
    if (isBack) g.setEdge(e.target, e.source, { weight: 1, minlen: 1 }, `b${i}`);
    else g.setEdge(e.source, e.target, { weight: 2, minlen: 1 }, `e${i}`);
  });

  try {
    dagre.layout(g);
  } catch {
    // dagre can fail on some compound graphs ("Not possible to find intersection…"): retry flat, then
    // fall back to plain columns by depth so the button never does nothing.
    if (clusters.size) return layeredLayout(nodes.map(({ parent: _p, ...n }) => n), edges, opts);
    return { positions: columnsByDepth(nodes, valid, backEdges, direction, opts.startId), backEdges };
  }

  const positions: Record<string, { x: number; y: number }> = {};
  for (const n of nodes) {
    const p = g.node(n.id) as { x: number; y: number; width: number; height: number } | undefined;
    if (p) positions[n.id] = { x: Math.round(p.x - n.width / 2), y: Math.round(p.y - n.height / 2) };
  }
  return { positions, backEdges };
}
