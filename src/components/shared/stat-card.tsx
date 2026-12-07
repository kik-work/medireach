import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatTone = "primary" | "sky" | "amber" | "emerald" | "violet" | "rose";

const TONE: Record<StatTone, string> = {
  primary: "bg-primary/10 text-primary",
  sky: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  emerald: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  violet: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  rose: "bg-rose-500/10 text-rose-700 dark:text-rose-300",
};

interface Props {
  label: string;
  value: string | number;
  icon: LucideIcon;
  hint?: string;
  tone?: StatTone;
  /** Makes the whole tile a link to the page behind the number. */
  href?: string;
}

/** One headline number. Text stays in text colours; the tone only tints the icon. */
export function StatCard({ label, value, icon: Icon, hint, tone = "primary", href }: Props) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</p>
        <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg sm:size-9", TONE[tone])}>
          <Icon className="size-4" />
        </span>
      </div>
      <p className="mt-1 truncate text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</p>
      {hint && <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>}
      {href && <ArrowUpRight className="absolute bottom-3 right-3 size-4 text-muted-foreground/0 transition group-hover:text-primary" aria-hidden />}
    </>
  );
  const cls = "group relative block min-w-0 rounded-xl bg-card p-3.5 text-card-foreground ring-1 ring-foreground/10 sm:p-4";
  return href ? (
    <Link href={href} className={cn(cls, "transition hover:-translate-y-0.5 hover:shadow-md hover:ring-primary/40 focus-visible:outline-2 focus-visible:outline-primary")}>{body}</Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
