"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { api, type ApiResult } from "@/lib/api";
import type { DashboardData } from "@/lib/dashboard-types";

export type { DashboardData, DashUser } from "@/lib/dashboard-types";

type Method = "POST" | "PATCH" | "DELETE";

interface Ctx {
  data: DashboardData;
  refresh: () => Promise<void>;
  /** Calls the server, then reloads the dashboard data on success. */
  run: <T = unknown>(method: Method, url: string, body?: unknown) => Promise<ApiResult<T>>;
}

const DataContext = createContext<Ctx | null>(null);

/** Coming back to the tab fires both "focus" and "visibilitychange": one reload is enough. */
const FOCUS_GAP_MS = 2000;

/** A dashboard left open still shows what arrives meanwhile, e.g. a prescription waiting for the admin. */
const POLL_MS = 30_000;

/** Number of the newest load. Only one dashboard is on screen at a time, so one counter will do. */
let latestLoad = 0;

/**
 * Loads this user's dashboard data from the server (/api/dashboard). Other people change it too (a doctor
 * opens for bookings, a pharmacy confirms an order), so it is reloaded after every change made here, on
 * every page change, when the user comes back to the tab, and on a timer while the tab is visible.
 */
export function DashboardDataProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, refresh: refreshUser } = useAuth();
  const userId = user?.id;
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const call = ++latestLoad;
    const r = await api<DashboardData>("GET", "/api/dashboard");
    // A newer load started meanwhile: an older answer must not overwrite it.
    if (call !== latestLoad) return;
    // Signed out, or signed in as someone else, in another tab: RoleDashboard then shows the right page.
    if (r.ok ? r.data.me.id !== userId : r.status === 401) return refreshUser();
    if (r.ok) {
      setData(r.data);
      setError(null);
    } else {
      setError(r.error);
    }
  }, [userId, refreshUser]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount and on every page change
    void refresh();
  }, [refresh, pathname]);

  useEffect(() => {
    let last = 0;
    const onReturn = () => {
      if (document.hidden || Date.now() - last < FOCUS_GAP_MS) return;
      last = Date.now();
      void refresh();
    };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onReturn);
    const timer = setInterval(() => { if (!document.hidden) void refresh(); }, POLL_MS);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onReturn);
    };
  }, [refresh]);

  const run = useCallback<Ctx["run"]>(
    async <T,>(method: Method, url: string, body?: unknown) => {
      const r = await api<T>(method, url, body);
      if (r.ok) await refresh();
      return r;
    },
    [refresh],
  );

  const value = useMemo(() => (data ? { data, refresh, run } : null), [data, refresh, run]);

  if (!value) {
    return error ? (
      <div className="flex flex-col items-center gap-3 py-24 text-center">
        <p className="text-sm text-destructive">{error}</p>
        <Button variant="outline" onClick={refresh}>Try again</Button>
      </div>
    ) : (
      <div className="flex justify-center py-24">
        <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" role="status" aria-label="Loading" />
      </div>
    );
  }
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

function useCtx() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("Dashboard hooks must be used inside <DashboardDataProvider>");
  return ctx;
}

/** The role-scoped data plus `run` / `refresh`. */
export function useDashboardData(): DashboardData & Pick<Ctx, "run" | "refresh"> {
  const { data, run, refresh } = useCtx();
  return { ...data, run, refresh };
}
