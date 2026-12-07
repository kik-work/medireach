import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runDueRefills } from "@/lib/services/refill.service";
import { withDb } from "@/lib/with-db";

export const dynamic = "force-dynamic";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** True when the request carries "Authorization: Bearer <CRON_SECRET>", as Vercel Cron sends it. */
function fromCron(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`));
}

/**
 * GET /api/cron/refills - places the orders of auto-refills that are due. Called once a day by Vercel Cron
 * (vercel.json), where the hourly timer in src/instrumentation.ts cannot run. 404 without the CRON_SECRET.
 */
export const GET = withDb(async function GET(req: Request) {
  if (!fromCron(req)) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const runs = runDueRefills();
  return NextResponse.json({ data: { placed: runs.filter((r) => r.ok).length, failed: runs.filter((r) => !r.ok).length } });
});
