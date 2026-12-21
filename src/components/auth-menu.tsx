import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { Compass, FolderKanban, LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSessionUser } from "@/lib/agreements";
import { getAccessToken, getStoredUser, logout, type SessionUser } from "@/lib/api";

/** Where everyone lands after signing in, signing up or verifying: the projects list, whatever their account roles. */
export function homeFor(_user?: SessionUser): "/projects" {
  return "/projects";
}

/** Sign-in / sign-up pages are pointless once you're signed in: send people to their projects. */
export function useRedirectIfSignedIn(): void {
  useEffect(() => {
    const user = getStoredUser();
    if (user && getAccessToken()) window.location.replace(homeFor(user));
  }, []);
}

const initials = (u: SessionUser) =>
  `${u.firstName?.[0] ?? ""}${u.lastName?.[0] ?? ""}`.toUpperCase() ||
  u.email[0]?.toUpperCase() ||
  "?";

const itemCls =
  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm font-semibold";

/**
 * Right-hand side of every header: a profile menu when signed in, Sign in / Sign up when not.
 * Used by the app shell and the home page so both always agree.
 */
export function AuthMenu() {
  const { user, ready } = useSessionUser();

  // Reserve the space before the session is read so the header doesn't jump.
  if (!ready) return <div className="h-11 w-11" aria-hidden />;

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link
          to="/auth/signup"
          className="hidden items-center rounded-full border border-primary px-5 py-2 text-sm font-bold transition hover:bg-primary hover:text-background sm:inline-flex"
        >
          Sign up
        </Link>
        <Link
          to="/auth/signin"
          className="inline-flex items-center rounded-full bg-primary px-5 py-2 text-sm font-bold text-background transition hover:opacity-90"
        >
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Open profile menu"
        className="flex h-11 w-11 items-center justify-center rounded-full bg-primary text-sm font-black text-background outline-none ring-offset-2 ring-offset-background transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {initials(user)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 rounded-2xl p-2">
        <DropdownMenuLabel className="px-3 py-2 font-normal">
          <p className="truncate text-sm font-black text-foreground">
            {[user.firstName, user.lastName].filter(Boolean).join(" ") || user.email}
          </p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className={itemCls}>
          <Link to="/projects">
            <FolderKanban className="h-4 w-4" aria-hidden /> Projects
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => window.dispatchEvent(new Event("notrap:start-tour"))}
          className={itemCls}
        >
          <Compass className="h-4 w-4" aria-hidden /> Take the tour
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => void logout().finally(() => (window.location.href = "/"))}
          className={`${itemCls} text-destructive focus:text-destructive`}
        >
          <LogOut className="h-4 w-4" aria-hidden /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
