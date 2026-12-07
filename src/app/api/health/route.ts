import { NextResponse } from "next/server";
import { dbMode } from "@/lib/data";
import { withDb } from "@/lib/with-db";

export const dynamic = "force-dynamic";

/** GET /api/health - where data is kept right now: "file", "mongo", or "readonly" (MongoDB unreachable). */
export const GET = withDb(async function GET() {
  return NextResponse.json({ data: { database: dbMode() } }, { headers: { "Cache-Control": "no-store" } });
});
