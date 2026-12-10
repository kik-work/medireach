"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, LoaderCircle, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { ApiResult } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Keeps the spinner up long enough to be seen when the server answers at once. */
const MIN_LOADING_MS = 500;
const SUCCESS_CLOSE_MS = 3000;

export interface DecisionText {
  /** Shown beside the spinner, e.g. "Approving Dr. Rahman…". */
  loading: string;
  /** Shown when the server accepts the decision. A failure shows the server's own error. */
  success: string;
}

type Decide = <T>(call: Promise<ApiResult<T>>, text: DecisionText) => Promise<ApiResult<T>>;

type State = { phase: "loading" | "success" | "fail"; text: string };

const DecisionContext = createContext<Decide | null>(null);

const VIEW = {
  loading: { title: "Please wait", Icon: LoaderCircle, tone: "bg-primary/10 text-primary", spin: "animate-spin" },
  success: { title: "Success", Icon: CheckCircle2, tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", spin: "" },
  fail: { title: "Failed", Icon: XCircle, tone: "bg-destructive/10 text-destructive", spin: "" },
} as const;

/**
 * One pop-up for every approve / reject button: a spinner while the server works, then the result.
 * It sits above the pages because the row or form that was clicked often disappears once the decision is saved.
 */
export function DecisionProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Kept while the pop-up fades out, so its content does not vanish first.
  const [state, setState] = useState<State>({ phase: "loading", text: "" });
  const { phase, text } = state;

  const decide = useCallback<Decide>(async (call, texts) => {
    setState({ phase: "loading", text: texts.loading });
    setOpen(true);
    const [r] = await Promise.all([call, new Promise((resolve) => setTimeout(resolve, MIN_LOADING_MS))]);
    setState(r.ok ? { phase: "success", text: texts.success } : { phase: "fail", text: r.error });
    return r;
  }, []);

  // A success closes by itself. A failure stays until it is read.
  useEffect(() => {
    if (!open || phase !== "success") return;
    const timer = setTimeout(() => setOpen(false), SUCCESS_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open, phase]);

  const { title, Icon, tone, spin } = VIEW[phase];

  return (
    <DecisionContext.Provider value={decide}>
      {children}
      {/* Cannot be dismissed while loading: that also blocks a second click. */}
      <Dialog open={open} onOpenChange={(next) => { if (phase !== "loading") setOpen(next); }}>
        <DialogContent className="max-w-sm">
          <div className="flex flex-col items-center gap-3 px-6 py-8 text-center" aria-busy={phase === "loading"}>
            <span className={cn("flex size-14 items-center justify-center rounded-full", tone)}><Icon className={cn("size-7", spin)} /></span>
            <DialogTitle className="text-lg">{title}</DialogTitle>
            <p key={phase} role={phase === "fail" ? "alert" : "status"} className="text-muted-foreground">{text}</p>
            {phase !== "loading" && (
              <Button autoFocus variant={phase === "fail" ? "outline" : "default"} className="mt-2 h-10 px-6" onClick={() => setOpen(false)}>
                {phase === "fail" ? "Close" : "OK"}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </DecisionContext.Provider>
  );
}

/** Reports an approve / reject call in the pop-up and hands back the server's answer. */
export function useDecision(): Decide {
  const decide = useContext(DecisionContext);
  if (!decide) throw new Error("useDecision must be used inside <DecisionProvider>");
  return decide;
}
