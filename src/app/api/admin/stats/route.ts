import { NextResponse } from "next/server";
import { getPlatformStats } from "@/lib/services/admin.service";
import { withDb } from "@/lib/with-db";

/** GET /api/admin/stats - localhost only (enforced in src/proxy.ts). */
export const GET = withDb(async function GET() {
  return NextResponse.json({ data: getPlatformStats() });
});
