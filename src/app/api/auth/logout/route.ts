import { NextResponse } from "next/server";
import { endSession } from "@/lib/auth";
import { withDb } from "@/lib/with-db";

/** POST /api/auth/logout */
export const POST = withDb(async function POST() {
  await endSession();
  return NextResponse.json({ data: null });
});
