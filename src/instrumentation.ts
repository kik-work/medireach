/**
 * Runs once when the Next.js server starts. Starts an hourly timer that places the orders of
 * refills with auto-order switched on once they are due (src/lib/services/refill.service.ts).
 * On Vercel, functions sleep between requests, so the daily cron in vercel.json calls
 * /api/cron/refills instead.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL) return;
  const { runInDb } = await import("@/lib/data");
  const { runDueRefills } = await import("@/lib/services/refill.service");
  const tick = async () => {
    try {
      // Loads the latest MongoDB data first and waits until the new orders are stored (file mode: runs directly).
      const run = await runInDb(() => runDueRefills());
      if (!run.ok) return console.error(`[refills] automatic run not saved: ${run.error === "readonly" ? "database unreachable" : "write failed"}`);
      const runs = run.value;
      if (runs.length) console.log(`[refills] ${runs.filter((r) => r.ok).length} placed, ${runs.filter((r) => !r.ok).length} failed`);
    } catch (error) {
      console.error("[refills] automatic run failed", error);
    }
  };
  void tick();
  setInterval(() => void tick(), 60 * 60 * 1000).unref();
}
