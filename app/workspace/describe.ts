import type { Translator } from "~/i18n/core";

/** Label + icon for a workspace URL. `titleOf` returns the (content-language) title of a document. */
export function describeUrl(url: string, base: string, titleOf: (id: string) => string | undefined, t: Translator) {
  const [path, search = ""] = url.split("?");
  const rest = path.slice(base.length);
  const params = new URLSearchParams(search);
  if (rest === "" || rest === "/") return { label: t("workspace.home"), icon: "house" };
  if (rest.startsWith("/editor/")) {
    const ids = [rest.slice("/editor/".length).split("/")[0], ...(params.get("with")?.split(",").filter(Boolean) ?? [])];
    const titles = ids.map((i) => titleOf(i)).filter(Boolean) as string[];
    return { label: titles.length ? titles.join(" › ") : t("workspace.trail.world"), icon: "globe" };
  }
  if (rest.startsWith("/editor")) return { label: t("workspace.trail.world"), icon: "globe" };
  if (rest.startsWith("/manuscript")) return { label: "Manuscript", icon: "pen-line" };
  if (rest.startsWith("/tools")) return { label: t("workspace.tools"), icon: "wrench" };
  if (rest.startsWith("/wiki")) return { label: t("workspace.wiki"), icon: "book-open-text" };
  return { label: t("workspace.trail.world"), icon: "globe" };
}
