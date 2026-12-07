"use client";

import { useEffect, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { api } from "@/lib/api";

/** A strip across the top while MongoDB cannot be reached: data shows, but changes are not saved. */
export function DbStatusBanner() {
  const [readonly, setReadonly] = useState(false);

  useEffect(() => {
    let alive = true;
    api<{ database: string }>("GET", "/api/health").then((r) => {
      if (alive) setReadonly(r.ok && r.data.database === "readonly");
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!readonly) return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
      <TriangleAlert className="size-4 shrink-0" />
      The database cannot be reached. You are seeing saved data; changes cannot be saved right now.
    </div>
  );
}
