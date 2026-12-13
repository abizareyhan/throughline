import { useEffect, useState } from "react";

export type ContentWidth = "compact" | "standard" | "wide" | "full";

export const CONTENT_WIDTH_OPTIONS: Array<{ id: ContentWidth; label: string; className: string }> = [
  { id: "compact", label: "Compact", className: "max-w-[760px]" },
  { id: "standard", label: "Standard", className: "max-w-[960px]" },
  { id: "wide", label: "Wide", className: "max-w-[1240px]" },
  { id: "full", label: "Full", className: "max-w-none" },
];

const STORAGE_KEY = "tl:content-width";
const EVENT_NAME = "tl:content-width-change";
const DEFAULT_WIDTH: ContentWidth = "wide";

function readWidth(): ContentWidth {
  if (typeof localStorage === "undefined") return DEFAULT_WIDTH;
  const v = localStorage.getItem(STORAGE_KEY);
  return CONTENT_WIDTH_OPTIONS.some((o) => o.id === v) ? (v as ContentWidth) : DEFAULT_WIDTH;
}

export function setContentWidth(width: ContentWidth) {
  if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, width);
  window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: width }));
}

export function useContentWidth() {
  const [width, setWidth] = useState<ContentWidth>(DEFAULT_WIDTH);

  useEffect(() => {
    setWidth(readWidth());
    const onCustom = (e: Event) => setWidth((e as CustomEvent<ContentWidth>).detail ?? readWidth());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setWidth(readWidth());
    };
    window.addEventListener(EVENT_NAME, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT_NAME, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const option = CONTENT_WIDTH_OPTIONS.find((o) => o.id === width) ?? CONTENT_WIDTH_OPTIONS[2];
  return { width, setWidth: setContentWidth, maxWidthClass: option.className };
}
