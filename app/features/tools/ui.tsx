// Shared visual pieces for tool catalog views (no workspace dependency — safe for public pages).
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { formatCount, type CatalogTool } from "./catalog";

export function hueOf(s: string) {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

export function timeAgo(iso: string | Date) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const s = Math.max(1, Math.round((Date.now() - d.getTime()) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function ToolGlyph({ tool, size = 40, className }: { tool: Pick<CatalogTool, "slug" | "icon">; size?: number; className?: string }) {
  const h = hueOf(tool.slug);
  return (
    <span
      className={cn("grid shrink-0 place-items-center rounded-xl border border-white/10 text-white shadow-inner", className)}
      style={{
        width: size,
        height: size,
        background: `linear-gradient(135deg, hsl(${h} 42% 36%), hsl(${(h + 50) % 360} 38% 16%))`,
      }}
    >
      <Icon name={tool.icon} size={Math.round(size * 0.46)} />
    </span>
  );
}

export function ToolBadge({ badge, status, className }: { badge?: CatalogTool["badge"]; status?: CatalogTool["status"]; className?: string }) {
  if (status && status !== "published")
    return (
      <span
        className={cn(
          "rounded-full border px-1.5 py-px font-mono text-[9px] tracking-wider uppercase",
          status === "review" ? "border-amber-400/40 text-amber-200" : status === "rejected" ? "border-rose-400/40 text-rose-200" : "border-white/20 text-muted",
          className,
        )}
      >
        {status === "review" ? "in review" : status}
      </span>
    );
  if (!badge) return null;
  return (
    <span
      className={cn(
        "rounded-full border px-1.5 py-px font-mono text-[9px] tracking-wider uppercase",
        badge === "core" ? "border-accent/40 text-accent" : badge === "beta" ? "border-sky-400/40 text-sky-200" : "border-amber-400/40 text-amber-200",
        className,
      )}
    >
      {badge}
    </span>
  );
}



/** A catalog row: icon, name, tagline and an on/off toggle for the current world. */
export function ToolRow({
  tool,
  onOpen,
  onToggle,
  busy,
  className,
}: {
  tool: CatalogTool;
  onOpen?: () => void;
  onToggle?: () => void;
  busy?: boolean;
  className?: string;
}) {
  return (
    <div
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen}
      onKeyDown={(e) => onOpen && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen())}
      className={cn(
        "group flex items-center gap-3 rounded-xl px-2.5 py-2 text-left transition",
        onOpen && "cursor-pointer hover:bg-white/[0.06]",
        className,
      )}
    >
      <ToolGlyph tool={tool} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13.5px] font-medium">{tool.name}</span>
          <ToolBadge badge={tool.badge} status={tool.status} />
        </div>
        <div className="truncate text-xs text-muted">{tool.tagline}</div>
      </div>
      {onToggle && (
        <button
          aria-label={tool.installed ? `${tool.name} is installed` : `Install ${tool.name}`}
          disabled={busy}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          className={cn(
            "grid h-8 w-8 shrink-0 place-items-center rounded-full border transition",
            tool.installed ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-line bg-white/5 text-fg/80 hover:bg-white/15 hover:text-fg",
          )}
        >
          <Icon name={busy ? "loader-circle" : tool.installed ? "check" : "plus"} size={15} className={busy ? "animate-spin" : undefined} />
        </button>
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: Array<{ value: T; label: string; icon?: string }>;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("panel inline-flex items-center gap-0.5 rounded-xl p-0.5", className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex h-8 items-center gap-1.5 rounded-[10px] px-3.5 text-[13px] font-medium transition",
            value === o.value ? "bg-white/14 text-fg shadow-sm" : "text-muted hover:text-fg",
          )}
        >
          {o.icon && <Icon name={o.icon} size={14} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
