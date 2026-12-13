/** Throughline mark: a crescent orbiting a small world. Original artwork. */
export function Logo({ size = 22, withText = false, className }: { size?: number; withText?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
        <circle cx="14" cy="16" r="7" fill="currentColor" />
        <path d="M22.5 6.5a12 12 0 0 1 0 19" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity=".85" />
        <circle cx="26" cy="9" r="1.6" fill="currentColor" opacity=".7" />
      </svg>
      {withText && <span className="text-[15px] font-semibold tracking-tight">throughline</span>}
    </span>
  );
}
