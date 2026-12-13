import { icons, type LucideProps } from "lucide-react";

const toPascal = (name: string) =>
  name
    .split(/[-_ ]/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join("");

export type IconName = string;

/** Older / renamed lucide names → names that exist in the installed version. */
const ALIASES: Record<string, string> = {
  "trash-2": "trash",
  "circle-help": "circle-question-mark",
  "help-circle": "circle-question-mark",
  "building-2": "building",
  history: "rotate-ccw",
  filter: "funnel",
  "align-left": "text-align-start",
  "align-center": "text-align-center",
  "align-right": "text-align-end",
  "book-marked": "bookmark",
  waves: "waves-horizontal",
  "file-plus-2": "file-plus",
  "box-select": "square-dashed",
  "gantt-chart": "chart-gantt",
};

/** The lucide component for a kebab-case name (aliases resolved), or null. */
export function lucideIcon(name: string): React.ComponentType<LucideProps> | null {
  return (icons as Record<string, React.ComponentType<LucideProps>>)[toPascal(ALIASES[name] ?? name)] ?? null;
}

/** Renders a lucide icon by kebab-case name (e.g. "map-pin"). Falls back to a dot. */
export function Icon({ name, size = 16, ...rest }: { name: IconName | null | undefined } & LucideProps) {
  const Cmp = (name && lucideIcon(name)) || icons.Circle;
  return <Cmp size={size} strokeWidth={1.75} {...rest} />;
}

/** Curated icon choices for types, pins, timeline items, relationships. */
export const ICON_CHOICES = [
  "user-round", "users", "crown", "swords", "shield", "castle", "map-pin", "map", "mountain", "trees",
  "waves", "flame", "leaf", "gem", "scroll-text", "book-open", "feather", "sparkles", "moon", "sun",
  "star", "skull", "heart", "anchor", "ship", "tent", "landmark", "church", "house", "building-2",
  "wand-sparkles", "flask-conical", "coins", "key-round", "lock", "eye", "calendar-days", "hourglass",
  "flag", "compass", "bird", "cat", "dog", "fish", "bug", "rabbit", "snowflake", "cloud-lightning",
  "zap", "handshake", "baby", "heart-crack", "link", "tag", "file-text", "music", "dice-5", "axe",
] as const;
