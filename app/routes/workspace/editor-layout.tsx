import { Outlet } from "react-router";
import { Sidebar } from "~/workspace/Sidebar";
import { TabDropZone, TabStrip } from "~/workspace/TabStrip";

export default function EditorLayout() {
  return (
    <div className="flex h-full min-h-0 gap-2 px-2 pb-2">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TabStrip />
        <TabDropZone>
          <Outlet />
        </TabDropZone>
      </div>
    </div>
  );
}
