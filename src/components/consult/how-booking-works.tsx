"use client";

import { Popover } from "@base-ui/react/popover";
import { CalendarCheck, Info, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const STEPS = [
  { title: "Describe your problem", text: "Or browse all doctors." },
  { title: "Pick a doctor", text: "Choose one who is taking appointments." },
  { title: "Choose a free time", text: "The doctor confirms it." },
  { title: "Join by video call or chat", text: "Share reports and get a digital prescription." },
];

/** Button that opens the booking steps beside it, so the doctor list keeps the page to itself. */
export function HowBookingWorks() {
  return (
    <Popover.Root>
      <Popover.Trigger render={<Button variant="outline" className="h-9 px-3.5" />}>
        <Info className="text-primary" /> How booking works
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} collisionPadding={16} className="z-50">
          {/* The portal sits outside the dashboard shell, so it carries the dashboard type styles itself. */}
          <Popover.Popup
            data-slot="how-booking"
            className="dashboard-ui max-h-(--available-height) w-[min(24rem,var(--available-width))] origin-(--transform-origin) overflow-y-auto rounded-2xl bg-card p-5 text-card-foreground shadow-xl ring-1 ring-foreground/10 outline-none transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><CalendarCheck className="size-4.5" /></span>
              <Popover.Title className="min-w-0 flex-1 text-lg font-bold tracking-tight">How booking works</Popover.Title>
              <Popover.Close render={<Button variant="ghost" size="icon-sm" aria-label="Close" />}><X /></Popover.Close>
            </div>

            <ol className="mt-5">
              {STEPS.map((s, i) => (
                <li key={s.title} className="group relative flex gap-3.5 pb-5 last:pb-0">
                  <span aria-hidden className="absolute top-9 bottom-1 left-3.5 w-px bg-primary/25 group-last:hidden" />
                  <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold tabular-nums text-primary-foreground">{i + 1}</span>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-sm font-semibold">{s.title}</p>
                    <p className="text-sm text-muted-foreground">{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="mt-5 border-t pt-3.5 text-xs text-muted-foreground">The fee is paid at the visit. Doctor photos are sample images.</p>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
