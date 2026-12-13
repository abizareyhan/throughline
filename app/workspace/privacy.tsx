import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from "react";

export type PrivacyStyle = "abstract" | "monochrome" | "frosted";

const STORAGE_KEY_ENABLED = "tl_privacy_enabled";
const STORAGE_KEY_STYLE = "tl_privacy_style";

interface PrivacyContextValue {
  enabled: boolean;
  style: PrivacyStyle;
  toggle: () => void;
  setEnabled: (enabled: boolean) => void;
  setStyle: (style: PrivacyStyle) => void;
  relockAll: () => void;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export function usePrivacy(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) {
    throw new Error("usePrivacy must be used within a PrivacyProvider");
  }
  return ctx;
}

export function PrivacyProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(STORAGE_KEY_ENABLED) === "true";
    } catch {
      return false;
    }
  });

  const [style, setStyleState] = useState<PrivacyStyle>(() => {
    if (typeof window === "undefined") return "abstract";
    try {
      const saved = localStorage.getItem(STORAGE_KEY_STYLE);
      if (saved === "monochrome" || saved === "frosted" || saved === "abstract") {
        return saved;
      }
    } catch {}
    return "abstract";
  });

  // Keep DOM datasets in sync with state
  useEffect(() => {
    const root = document.documentElement;
    if (enabled) {
      root.dataset.privacy = "true";
      root.dataset.privacyStyle = style;
    } else {
      delete root.dataset.privacy;
      delete root.dataset.privacyStyle;
    }
  }, [enabled, style]);

  const relockAll = useCallback(() => {
    const unlocked = document.querySelectorAll(".privacy-unlocked");
    unlocked.forEach((el) => el.classList.remove("privacy-unlocked"));
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    try {
      localStorage.setItem(STORAGE_KEY_ENABLED, String(next));
    } catch {}
    if (!next) {
      relockAll();
    }
  }, [relockAll]);

  const toggle = useCallback(() => {
    setEnabledState((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY_ENABLED, String(next));
      } catch {}
      if (!next) {
        relockAll();
      }
      return next;
    });
  }, [relockAll]);

  const setStyle = useCallback((next: PrivacyStyle) => {
    setStyleState(next);
    try {
      localStorage.setItem(STORAGE_KEY_STYLE, next);
    } catch {}
  }, []);

  // Global "Alt + P" / "Option + P" shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is actively typing in an input / textarea / contenteditable
      const active = document.activeElement;
      const isInput =
        active &&
        (active.tagName === "INPUT" ||
          active.tagName === "TEXTAREA" ||
          (active as HTMLElement).isContentEditable);

      if (isInput) return;

      if (e.altKey && (e.key === "p" || e.key === "P" || e.code === "KeyP")) {
        e.preventDefault();
        toggle();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggle]);

  // Click-to-unlock interceptor in capture phase
  useEffect(() => {
    if (!enabled) return;

    const onClickCapture = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Find if clicked element is an image, video, or a privacy-shielded container
      const shield = target.closest<HTMLElement>(
        "img, video, [data-privacy-target], .privacy-shield"
      );

      if (shield && !shield.classList.contains("privacy-unlocked")) {
        // Intercept first click to unlock
        e.preventDefault();
        e.stopPropagation();
        shield.classList.add("privacy-unlocked");
      }
    };

    window.addEventListener("click", onClickCapture, true);
    return () => window.removeEventListener("click", onClickCapture, true);
  }, [enabled]);

  return (
    <PrivacyContext.Provider
      value={{
        enabled,
        style,
        toggle,
        setEnabled,
        setStyle,
        relockAll,
      }}
    >
      {children}
    </PrivacyContext.Provider>
  );
}
