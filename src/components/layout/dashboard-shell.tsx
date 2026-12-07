"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight, CalendarDays, ExternalLink, LogOut, Menu, Pill, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/constants";
import { doctorImage } from "@/lib/images";
import { useAuth } from "@/components/auth/auth-provider";
import type { Session } from "@/lib/session";
import { cn } from "@/lib/utils";

export interface NavItem {
  /** Omit for pages that do not exist yet: shown disabled with a "Soon" tag. */
  href?: string;
  label: string;
  icon: LucideIcon;
  /** Count shown beside the label, e.g. requests waiting. Hidden when 0. */
  badge?: number;
  /** Shown in the phone tab bar (keep it to four per role), under this shorter label. */
  tab?: string;
}

export interface NavGroup {
  title?: string;
  items: NavItem[];
}

interface Props {
  roleLabel: string;
  /** The role's home path. Links outside it open public pages and get an arrow. */
  home: string;
  user: Session;
  nav: NavGroup[];
  children: React.ReactNode;
}

const initials = (name: string) =>
  name.replace(/^dr\.?\s+/i, "").split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "U";

const pathOf = (href: string) => href.split("?")[0];

/** The nav item whose path is the longest prefix of the current path, so nested pages light up their parent. */
function activeHref(pathname: string, items: NavItem[]) {
  let best: string | undefined;
  for (const { href } of items) {
    if (!href) continue;
    const p = pathOf(href);
    if ((pathname === p || pathname.startsWith(`${p}/`)) && (!best || p.length > pathOf(best).length)) best = href;
  }
  return best;
}

function CountBadge({ n, className }: { n?: number; className?: string }) {
  if (!n) return null;
  return (
    <span className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold tabular-nums text-primary-foreground", className)}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

function Avatar({ name, src, className }: { name: string; src?: string; className?: string }) {
  if (src) {
    return (
      <span className={cn("relative block size-9 shrink-0 overflow-hidden rounded-full bg-muted ring-1 ring-primary/20", className)} aria-hidden>
        <Image src={src} alt="" fill sizes="72px" className="object-cover" />
      </span>
    );
  }
  return (
    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/25 to-primary/10 text-xs font-bold text-primary ring-1 ring-primary/20", className)} aria-hidden>
      {initials(name)}
    </span>
  );
}

/** Sidebar + header layout shared by every role dashboard. Phones get a bottom tab bar and a slide-in menu. */
export function DashboardShell({ roleLabel, home, user, nav, children }: Props) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { logout } = useAuth();

  const items = nav.flatMap((g) => g.items);
  const active = activeHref(pathname, items);
  const current = items.find((i) => i.href === active);
  const tabs = items.filter((i) => i.tab && i.href).slice(0, 4);
  const profileHref = `${home}/profile`;
  const today = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

  // While the phone menu is open: lock page scroll and close on Escape.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function onLogout() {
    await logout();
    router.replace(user.role === "admin" ? "/admin" : "/login");
  }

  return (
    <div className="dashboard-ui min-h-screen bg-muted">
      {open && <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] lg:hidden" onClick={() => setOpen(false)} aria-hidden />}

      <aside
        id="dashboard-menu"
        aria-label={`${roleLabel} menu`}
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col border-r bg-sidebar text-sidebar-foreground shadow-xl transition-[transform,visibility] duration-200 lg:visible lg:w-64 lg:translate-x-0 lg:shadow-none",
          open ? "visible translate-x-0" : "invisible -translate-x-full",
        )}
      >
        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b px-5">
          <Link href={home} onClick={() => setOpen(false)} className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm"><Pill className="size-4" /></span>
            <span className="text-lg font-bold tracking-tight">{APP_NAME}</span>
          </Link>
          <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary">{roleLabel}</span>
          <Button variant="ghost" size="icon-sm" className="ml-auto lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X /></Button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          {nav.map((group, gi) => (
            <div key={group.title ?? gi} className="mb-5 last:mb-0">
              {group.title && <p className="px-3 pb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{group.title}</p>}
              <ul className="space-y-0.5">
                {group.items.map(({ href, label, icon: Icon, badge }) => {
                  const cls = "relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors";
                  if (!href) {
                    return (
                      <li key={label}>
                        <span aria-disabled className={cn(cls, "cursor-not-allowed text-muted-foreground/60")}>
                          <Icon className="size-4" /> {label}
                          <span className="ml-auto rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase">Soon</span>
                        </span>
                      </li>
                    );
                  }
                  const isActive = href === active;
                  const leaves = !pathOf(href).startsWith(home);
                  return (
                    <li key={label}>
                      <Link
                        href={href}
                        onClick={() => setOpen(false)}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          cls,
                          isActive
                            ? "bg-primary/10 font-semibold text-primary before:absolute before:inset-y-1.5 before:-left-3 before:w-1 before:rounded-r-full before:bg-primary"
                            : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="truncate">{label}</span>
                        <span className="ml-auto flex items-center gap-1.5">
                          <CountBadge n={badge} />
                          {leaves && <><ArrowUpRight className="size-3.5 text-muted-foreground" aria-hidden /><span className="sr-only">(public site)</span></>}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t p-3">
          <Link href="/" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-foreground">
            <ExternalLink className="size-4" /> Public site
          </Link>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/70 sm:px-4 md:h-16 md:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} aria-controls="dashboard-menu"><Menu /></Button>

          {/* Phones and tablets: brand. Desktop: where you are. */}
          <Link href={home} className="flex items-center gap-2 font-bold lg:hidden">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Pill className="size-3.5" /></span>
            {APP_NAME}
          </Link>
          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-2 text-sm lg:flex">
            <Link href={home} className="text-muted-foreground hover:text-foreground">{roleLabel}</Link>
            {current && current.href !== home && (
              <>
                <span className="text-muted-foreground/50">/</span>
                <span className="truncate font-medium">{current.label}</span>
              </>
            )}
          </nav>

          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border bg-background px-3 py-1 text-xs text-muted-foreground md:inline-flex">
              <CalendarDays className="size-3.5" /> {today}
            </span>
            {/* Who is signed in, with log out. Phones show the avatar and the button only. */}
            <div className="flex items-center gap-1 rounded-xl bg-muted/60 p-1.5 sm:gap-2">
              <Link href={profileHref} aria-label="My profile" title="My profile" className="flex min-w-0 items-center gap-3 rounded-lg transition-colors hover:bg-background/70 sm:pl-0.5 sm:pr-2">
                <Avatar name={user.name} src={doctorImage(user.id, 160)} className="size-8" />
                <div className="hidden min-w-0 leading-tight sm:block">
                  <p className="max-w-40 truncate text-sm font-semibold lg:max-w-56">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{roleLabel}</p>
                </div>
              </Link>
              <Button variant="ghost" size="icon-sm" onClick={onLogout} aria-label="Log out" title="Log out"><LogOut /></Button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[90rem] p-4 pb-28 sm:p-5 sm:pb-28 md:p-6 md:pb-28 lg:p-8">{children}</main>
      </div>

      {/* Phone / tablet tab bar: the role's main pages plus the full menu. */}
      <nav aria-label="Quick navigation" className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 backdrop-blur lg:hidden">
        <ul className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map(({ href, tab, icon: Icon, badge }) => {
            const isActive = href === active;
            return (
              <li key={href}>
                <Link
                  href={href!}
                  aria-current={isActive ? "page" : undefined}
                  className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium", isActive ? "text-primary" : "text-muted-foreground")}
                >
                  {isActive && <span className="absolute top-0 h-0.5 w-8 rounded-b-full bg-primary" />}
                  <span className="relative">
                    <Icon className="size-5" />
                    <CountBadge n={badge} className="absolute -right-3 -top-2 h-4 min-w-4 px-1 text-[10px] ring-2 ring-background" />
                  </span>
                  <span className="max-w-full truncate px-1">{tab}</span>
                </Link>
              </li>
            );
          })}
          <li className={cn(tabs.length < 4 && "col-start-5")}>
            <button
              type="button"
              onClick={() => setOpen(true)}
              aria-expanded={open}
              aria-controls="dashboard-menu"
              className="flex h-16 w-full flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground"
            >
              <Menu className="size-5" />
              More
            </button>
          </li>
        </ul>
      </nav>
    </div>
  );
}
