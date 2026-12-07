import { NextResponse } from "next/server";
import { getSession, guard, readJson } from "@/lib/auth";
import { allow, clientKey } from "@/lib/rate-limit";
import { updateOwnProfile, type ProfileInput } from "@/lib/services/auth.service";
import { toSession } from "@/lib/session";
import { withDb } from "@/lib/with-db";

/** GET /api/auth/me - the signed-in user, or { data: null }. */
export const GET = withDb(async function GET() {
  const user = await getSession();
  return NextResponse.json({ data: user ? toSession(user) : null }, { headers: { "Cache-Control": "no-store" } });
});

/**
 * PATCH /api/auth/me { name?, city?, identifier?, currentPassword? } - the signed-in user edits their own profile.
 * A new login email/phone needs the current password. 10 password checks per 15 minutes.
 */
export const PATCH = withDb(async function PATCH(req: Request) {
  const { user, res } = await guard();
  if (res) return res;
  const body = await readJson<ProfileInput>(req);
  const input: ProfileInput = {
    name: typeof body.name === "string" ? body.name : undefined,
    city: typeof body.city === "string" ? body.city : undefined,
    identifier: typeof body.identifier === "string" ? body.identifier : undefined,
    currentPassword: typeof body.currentPassword === "string" ? body.currentPassword : undefined,
  };
  if (input.currentPassword && !allow(`password:${clientKey(req, user.id)}`, 10, 15 * 60_000)) {
    return NextResponse.json({ error: "Too many password attempts. Try again in a few minutes." }, { status: 429 });
  }
  const result = updateOwnProfile(user, input);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
  return NextResponse.json({ data: toSession(result.user) });
});
