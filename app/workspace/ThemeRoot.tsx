import { useEffect } from "react";
import { DEFAULT_THEME, themeVars } from "~/lib/themes";
import { useWorkspace } from "./context";

/** Applies the world theme (CSS variables, blurred backdrop, dotted grid + grain). */
export function ThemeRoot({ children }: { children: React.ReactNode }) {
  const ws = useWorkspace();
  const theme = ws.world.theme ?? DEFAULT_THEME;
  const vars = themeVars(theme, { dyslexic: ws.user.dyslexicFont });

  useEffect(() => {
    document.documentElement.dataset.mode = theme.mode;
    return () => {
      document.documentElement.dataset.mode = "dark";
    };
  }, [theme.mode]);

  // Menus, dialogs and popovers render in portals outside .tl-root — mirror the theme tokens onto <html>.
  const tokens = JSON.stringify(Object.entries(vars).filter(([k]) => k.startsWith("--tl-")));
  useEffect(() => {
    const root = document.documentElement;
    const entries = JSON.parse(tokens) as Array<[string, string]>;
    for (const [k, v] of entries) root.style.setProperty(k, v);
    return () => {
      for (const [k] of entries) root.style.removeProperty(k);
    };
  }, [tokens]);

  return (
    <div className="tl-root" data-mode={theme.mode} style={vars}>
      <div className="tl-backdrop" />
      <div className="tl-overlay" />
      {ws.user.dyslexicFont && (
        <link rel="stylesheet" href="https://fonts.cdnfonts.com/css/opendyslexic" precedence="default" />
      )}
      {children}
    </div>
  );
}
