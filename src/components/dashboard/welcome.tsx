"use client";

import type { ReactNode } from "react";
import { CalendarDays } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";

function greeting(hour: number) {
  if (hour < 5) return "Good evening";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/**
 * Greeting banner at the top of each dashboard overview.
 * Dashboards render only in the browser (after the session check), so reading the clock here is safe.
 */
export function Welcome({ blurb, actions, meta }: { blurb: string; actions?: ReactNode; meta?: ReactNode }) {
  const { user } = useAuth();
  const now = new Date();
  const date = now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
  return (
    <section className="relative isolate overflow-hidden rounded-2xl bg-primary px-5 py-6 text-primary-foreground shadow-sm sm:px-7 sm:py-8">
      {/* Decoration only: soft rings and a dot grid. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -right-16 -top-24 size-72 rounded-full bg-white/10" />
        <div className="absolute -bottom-28 right-24 size-56 rounded-full bg-white/5" />
        <div className="absolute inset-0 bg-[radial-gradient(circle,rgb(255_255_255/0.14)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
        <div className="absolute inset-0 bg-gradient-to-br from-transparent via-transparent to-black/15" />
      </div>

      <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-medium text-primary-foreground/90 sm:text-sm">
            <CalendarDays className="size-3.5 sm:size-4" /> {date}
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-balance sm:text-3xl">
            {greeting(now.getHours())}, {user?.name}
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-primary-foreground/95 sm:text-base">{blurb}</p>
          {meta && <div className="mt-4 flex flex-wrap gap-2">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2 md:shrink-0 md:justify-end">{actions}</div>}
      </div>
    </section>
  );
}

/** Small translucent tag for facts shown in the banner (licence, status, city…). */
export function WelcomeChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium ring-1 ring-white/20 backdrop-blur-sm">
      {children}
    </span>
  );
}

/** Button styles that read on the coloured banner. */
export const bannerButton = {
  solid: "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white px-3.5 text-sm font-semibold text-primary shadow-sm transition hover:bg-white/90 dark:text-primary-foreground [&_svg]:size-4",
  ghost: "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-3.5 text-sm font-semibold text-primary-foreground ring-1 ring-white/30 transition hover:bg-white/20 [&_svg]:size-4",
};
