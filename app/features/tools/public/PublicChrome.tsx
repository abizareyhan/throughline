// Minimal marketing header/footer for the public tool pages.
import { Link, NavLink } from "react-router";
import { Logo } from "~/components/Logo";
import { cn } from "~/components/ui/cn";

export function PublicHeader({ user, redirectTo }: { user: { username: string } | null; redirectTo?: string }) {
  const q = redirectTo ? `?redirectTo=${encodeURIComponent(redirectTo)}` : "";
  return (
    <header className="sticky top-0 z-30 border-b border-white/5 bg-[#07070b]/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5">
        <Link to="/" className="text-white" aria-label="Throughline home">
          <Logo withText />
        </Link>
        <nav className="hidden items-center gap-5 text-sm text-white/60 sm:flex">
          <NavLink to="/tools" className={({ isActive }) => cn("hover:text-white", isActive && "text-white")}>
            Tools
          </NavLink>
        </nav>
        <div className="flex-1" />
        {user ? (
          <Link to="/worlds" className="rounded-full bg-white px-4 py-1.5 text-sm font-medium text-neutral-900 hover:bg-white/90">
            Your worlds
          </Link>
        ) : (
          <div className="flex items-center gap-4 text-sm">
            <Link to={`/login${q}`} className="text-white/70 hover:text-white">
              Log in
            </Link>
            <Link to={`/signup${q}`} className="rounded-full bg-white px-4 py-1.5 font-medium text-neutral-900 hover:bg-white/90">
              Start building
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-white/5">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-5 py-8 text-xs text-white/45">
        <Logo size={16} />
        <span>© Throughline</span>
        <div className="flex-1" />
        <Link to="/tools" className="hover:text-white">
          Tools
        </Link>
        <Link to="/login" className="hover:text-white">
          Log in
        </Link>
      </div>
    </footer>
  );
}
