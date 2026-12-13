// Small building blocks shared by the World settings sections.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Checkbox as UICheckbox, type CheckboxProps } from "~/components/ui/Checkbox";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { Dialog, DialogContent } from "~/components/ui/Overlay";
import { Slider as UISlider } from "~/components/ui/Slider";
import { cn } from "~/components/ui/cn";
import { formatNumber } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";

export function SectionHeader({
  title,
  description,
  badge,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  badge?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-start gap-3">
      <div className="min-w-0 flex-1">
        <h2 className="flex items-center gap-2 font-heading text-base">
          {title}
          {badge && <span className="rounded bg-white/10 px-1.5 py-px text-[9px] font-semibold tracking-wider text-muted">{badge}</span>}
        </h2>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-muted">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function SubHeading({ children, className }: { children: React.ReactNode; className?: string }) {
  return <h3 className={cn("mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase", className)}>{children}</h3>;
}

/** GET a world API path (relative to /api/worlds/:id/) into state. `null` skips the request. */
export function useApiData<T>(path: string | null) {
  const { api } = useWorkspace();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const reload = useCallback(async () => {
    if (!path) return;
    try {
      setData(await api<T>(path));
      setError(false);
    } catch {
      setError(true);
    }
  }, [path, api]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, setData, reload, error };
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  danger,
  requireText,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  /** User must type this exact text to enable the confirm button. */
  requireText?: string;
  onConfirm: () => unknown | Promise<unknown>;
  children?: React.ReactNode;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (!open) setTyped("");
  }, [open]);
  const blocked = requireText != null && typed !== requireText;
  async function run() {
    setBusy(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch {
      // errors are toasted by ws.api
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description} className="w-[min(92vw,420px)]">
        {children}
        {requireText != null && (
          <Input
            autoFocus
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !blocked && run()}
            placeholder={requireText}
            aria-label={t("worldSettings.shared.confirmationText")}
            className="mb-4"
          />
        )}
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button size="sm" variant={danger ? "danger" : "primary"} disabled={busy || blocked} onClick={run}>
            {busy && <Icon name="loader-circle" size={13} className="animate-spin" />}
            {confirmLabel ?? t("common.confirm")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** App checkbox at World settings's compact size; `onChange` receives the new checked state. */
export function Checkbox({ className, ...rest }: CheckboxProps) {
  return <UICheckbox className={cn("h-3.5 w-3.5", className)} {...rest} />;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  disabled,
}: {
  value: T;
  options: Array<{ value: T; label: string; icon?: string }>;
  onChange: (v: T) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div className={cn("inline-flex items-center gap-0.5 rounded-lg bg-white/5 p-0.5", className)} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition disabled:opacity-40",
            value === o.value ? "bg-white/12 text-fg" : "text-muted hover:text-fg",
          )}
        >
          {o.icon && <Icon name={o.icon} size={13} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  track,
  disabled,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Custom track background (e.g. a hue gradient). */
  track?: string;
  disabled?: boolean;
  label: string;
}) {
  return <UISlider min={min} max={max} step={step} value={value} track={track} disabled={disabled} aria-label={label} onChange={onChange} />;
}

export function EmptyState({ icon, title, children, className }: { icon: string; title: string; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-12 text-center", className)}>
      <Icon name={icon} size={22} className="mb-3 text-muted" />
      <div className="text-sm font-medium">{title}</div>
      {children && <div className="mt-1 max-w-sm text-xs text-muted">{children}</div>}
    </div>
  );
}

export function TagInput({ tags, onChange, disabled, placeholder }: { tags: string[]; onChange: (tags: string[]) => void; disabled?: boolean; placeholder?: string }) {
  const t = useT();
  const [v, setV] = useState("");
  const add = () => {
    const s = v.trim().toLowerCase();
    if (s && !tags.includes(s)) onChange([...tags, s]);
    setV("");
  };
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-1 rounded-lg border border-line bg-white/[0.03] p-1">
      {tags.map((tag) => (
        <span key={tag} className="flex items-center gap-1 rounded-md bg-white/8 px-1.5 py-0.5 text-[11px]">
          {tag}
          {!disabled && (
            <button aria-label={t("worldSettings.shared.removeTag", { tag })} onClick={() => onChange(tags.filter((x) => x !== tag))} className="opacity-60 hover:opacity-100">
              <Icon name="x" size={10} />
            </button>
          )}
        </span>
      ))}
      {!disabled && (
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            } else if (e.key === "Backspace" && !v && tags.length) onChange(tags.slice(0, -1));
          }}
          onBlur={add}
          placeholder={placeholder ?? t("worldSettings.shared.addTag")}
          className="h-6 min-w-20 flex-1 bg-transparent px-1 text-[11px] outline-none placeholder:text-muted/70"
        />
      )}
    </div>
  );
}

/** Pass the UI `locale` (t.locale) for localized digits and `unlimited` (t("worldSettings.shared.unlimited")) for ∞. */
export function formatBytes(n: number, locale?: string, unlimited = "Unlimited") {
  if (!Number.isFinite(n)) return unlimited;
  const num = (x: number, digits = 0) =>
    locale ? formatNumber(locale, x, { minimumFractionDigits: digits, maximumFractionDigits: digits }) : digits ? x.toFixed(digits) : String(x);
  if (n < 1024) return `${num(n)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v < 10 ? num(v, 1) : num(Math.round(v))} ${units[i]}`;
}

/** Pass the UI `locale` (t.locale) — without it the browser locale is used. */
export function formatDate(d: string | Date, locale?: string) {
  return new Date(d).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric" });
}

export function timeAgo(d: string | Date) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return formatDate(d);
}

/** Pass translated toasts: copyText(x, t("common.copied"), t("worldSettings.shared.copyFailed")). */
export function copyText(text: string, label = "Copied", failLabel = "Couldn't copy to the clipboard") {
  navigator.clipboard.writeText(text).then(
    () => toast.success(label),
    () => toast.error(failLabel),
  );
}

export const canAdminRole = (role: string) => role === "owner" || role === "admin";
