import { useEffect } from "react";
import type * as Y from "yjs";
import type { CollabHandle } from "~/collab/client";
import { useWorkspace } from "~/workspace/context";

/**
 * The sidebar/tab titles read from the database, which the collab server updates on its
 * debounced store. After a local meta change (title, type, cover, hidden…) re-fetch shortly after.
 */
export function useSidebarSync(collab: CollabHandle | null) {
  const ws = useWorkspace();
  useEffect(() => {
    if (!collab) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const onChange = (_e: Y.YMapEvent<unknown>, tr: Y.Transaction) => {
      if (!tr.local) return;
      clearTimeout(t);
      t = setTimeout(() => ws.revalidate(), 2600);
    };
    collab.meta.observe(onChange);
    return () => {
      clearTimeout(t);
      collab.meta.unobserve(onChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collab?.meta]);
}
