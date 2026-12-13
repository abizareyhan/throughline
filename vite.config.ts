import { cloudflare } from "@cloudflare/vite-plugin";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tailwindcss(),
    reactRouter(),
  ],
  environments: {
    ssr: {
      build: {
        minify: true,
      },
    },
  },
  resolve: {
    tsconfigPaths: true,
  },
  // Pre-bundle heavy client deps up front so lazily loaded editors don't trigger
  // "Outdated Optimize Dep" reloads in development.
  optimizeDeps: {
    include: [
      "react",
      "react-dom",
      "react-dom/client",
      "react-router",
      "radix-ui",
      "lucide-react",
      "cmdk",
      "sonner",
      "clsx",
      "tailwind-merge",
      "nanoid",
      "yjs",
      "@tiptap/core",
      "@tiptap/react",
      "@tiptap/react/menus",
      "@tiptap/pm/state",
      "@tiptap/pm/view",
      "@tiptap/starter-kit",
      "@tiptap/suggestion",
      "@tiptap/extension-collaboration",
      "@tiptap/extension-collaboration-caret",
      "@tiptap/extension-highlight",
      "@tiptap/extension-image",
      "@tiptap/extension-mention",
      "@tiptap/extension-placeholder",
      "@dagrejs/dagre",
      "@tiptap/extension-table",
      "@tiptap/extension-text-align",
      "@xyflow/react",
      "leaflet",
      "maplibre-gl",
      "react-force-graph-2d",
      "jszip",
      "marked",
    ],
  },
  // maplibre-gl's worker (imported with `?worker&url`) is an ES module worker.
  worker: { format: "es" },
  server: {
    warmup: {
      clientFiles: ["./app/root.tsx", "./app/routes/workspace/*.tsx", "./app/features/**/*.tsx", "./app/workspace/*.tsx"],
    },
  },
});
