import { Link } from "@tanstack/react-router";
import { type ReactNode } from "react";
import { Home, FolderKanban } from "lucide-react";
import type { ItemStatus, AgStatus } from "@/lib/agreements";
import { AuthMenu } from "@/components/auth-menu";
import { useSessionUser } from "@/lib/agreements";

const nav = [
  { to: "/", label: "Home", icon: Home },
  { to: "/projects", label: "Projects", icon: FolderKanban },
] as const;

/**
 * Header links. Projects only exists for signed-in people, so it is left out until a session is found: the server
 * render and the first client render (both signed out) then match, and visitors are not sent to a page that
 * only asks them to sign in.
 */
function useNavItems() {
  const { user, ready } = useSessionUser();
  return ready && user ? nav : nav.filter((n) => n.to === "/");
}

/** Bottom tab bar shown on phones (and in the Capacitor app). */
export function MobileNav() {
  const items = useNavItems();
  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed bottom-0 left-0 right-0 z-50 flex sm:hidden items-center justify-around border-t border-border bg-background/95 backdrop-blur px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      {items.map((n) => {
        const Icon = n.icon;
        return (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: n.to === "/" }}
            className="flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold text-muted-foreground transition hover:text-primary"
            activeProps={{ className: "!text-primary !font-black !scale-105" }}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            <span>{n.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Logo, main links and the profile menu. Shared by the app shell and the home page so they always match. */
export function HeaderBar({ fullWidth = true }: { fullWidth?: boolean } = {}) {
  const items = useNavItems();
  return (
    <div
      className={`mx-auto flex w-full items-center gap-3 px-4 py-3 sm:px-8 lg:px-10 ${
        fullWidth ? "" : "max-w-[1580px] 2xl:max-w-[1640px]"
      }`}
    >
      <Link
        to="/"
        className="shrink-0 font-display text-2xl font-extrabold tracking-tight sm:text-3xl"
      >
        <img src="/logo.png" alt="NoTrap" width={544} height={144} className="h-9 sm:h-11 w-auto" />
      </Link>
      <nav aria-label="Main" className="hidden flex-1 justify-center gap-1 text-sm sm:flex">
        {items.map((n) => (
          <Link
            key={n.to}
            to={n.to}
            activeOptions={{ exact: n.to === "/" }}
            className="border-b-2 border-transparent px-4 py-2.5 text-sm font-bold text-muted-foreground transition hover:text-primary"
            activeProps={{ className: "!border-primary !text-primary" }}
          >
            {n.label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto shrink-0">
        <AuthMenu />
      </div>
    </div>
  );
}

/** Footer links shared by the app shell and the home page. */
export function FooterNav() {
  const links = [
    { to: "/faq", label: "FAQ" },
    { to: "/privacy", label: "Privacy" },
    { to: "/terms", label: "Terms" },
    { to: "/contact", label: "Contact" },
  ] as const;
  return (
    <nav
      aria-label="Footer"
      className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground"
    >
      {links.map((l) => (
        <Link key={l.to} to={l.to} className="py-1 transition-colors hover:text-primary">
          {l.label}
        </Link>
      ))}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event("notrap:cookie-settings"))}
        className="py-1 transition-colors hover:text-primary"
      >
        Cookie settings
      </button>
    </nav>
  );
}

export function SiteShell({
  children,
  fullWidth = true,
  workspace = false,
  fill = false,
}: {
  children: ReactNode;
  fullWidth?: boolean;
  /** The page's content stretches to the footer (a flex column), for full-height layouts. */
  fill?: boolean;
  /** The signed-in workspace look (app tokens) for the whole page, header and footer included. Marketing pages omit it. */
  workspace?: boolean;
}) {
  return (
    <div className={`flex min-h-dvh flex-col font-sans${workspace ? " app-shell" : ""}`}>
      <header className="safe-top sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
        <HeaderBar fullWidth={fullWidth} />
      </header>

      <main
        id="main"
        tabIndex={-1}
        className={`flex-1 pb-20 outline-none ${fill ? "flex flex-col sm:pb-0" : "sm:pb-8"}`}
      >
        {children}
      </main>

      <MobileNav />

      <footer className="border-t border-border bg-card/40">
        <div
          className={`mx-auto flex w-full flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm sm:px-8 lg:px-10 ${
            fullWidth ? "" : "max-w-[1580px] 2xl:max-w-[1640px]"
          }`}
        >
          <span className="font-display text-foreground">© 2026 NoTrap.co</span>
          <FooterNav />
        </div>
      </footer>
    </div>
  );
}

/** Shown on pages that need a signed-in user of a given role. */
export function AuthRequired(_props: { role?: "provider" | "client" }) {
  return (
    <SiteShell>
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="font-display text-2xl font-black text-foreground">Sign in to continue</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Agreements and their files are stored securely on your account, so you need to be signed
          in.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            to="/auth/signin"
            className="rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-background"
          >
            Sign in
          </Link>
          <Link
            to="/auth/signup"
            className="rounded-xl border border-border bg-card px-5 py-2.5 text-xs font-bold text-foreground"
          >
            Create account
          </Link>
        </div>
      </div>
    </SiteShell>
  );
}
