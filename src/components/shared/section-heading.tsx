import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

/** Consistent section header: big title, short description, optional action on the right. */
export function SectionHeading({ title, description, action, className }: Props) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-8 gap-y-5", className)}>
      <div className="max-w-2xl space-y-3.5">
        <h2 className="text-3xl leading-[1.12] font-bold tracking-[-0.025em] text-balance md:text-[2.5rem]">{title}</h2>
        {description && <p className="max-w-[60ch] text-base leading-relaxed text-pretty text-muted-foreground md:text-lg">{description}</p>}
      </div>
      {action}
    </div>
  );
}
