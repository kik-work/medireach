import { NextResponse } from "next/server";
import { readJson } from "@/lib/auth";
import { findDoctors } from "@/lib/services/triage.service";
import { withDb } from "@/lib/with-db";

/** POST /api/doctors/suggest { query } → doctors found by name, plus specialties that fit the symptoms with the verified doctors of each (AI doctor finder). */
export const POST = withDb(async function POST(req: Request) {
  const { query } = await readJson<{ query?: unknown }>(req);
  if (typeof query !== "string" || query.trim().length < 2) {
    return NextResponse.json({ error: "Describe your symptoms or condition." }, { status: 400 });
  }
  return NextResponse.json({ data: findDoctors(query) });
});
