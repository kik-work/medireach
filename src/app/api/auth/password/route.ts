import { NextResponse } from "next/server";
import { guard, readJson } from "@/lib/auth";
import { allow, clientKey } from "@/lib/rate-limit";
import { changePassword } from "@/lib/services/auth.service";
import { withDb } from "@/lib/with-db";

/**
 * POST /api/auth/password { currentPassword, newPassword } - the signed-in user changes their password.
 * Passwords are stored as salted scrypt hashes, so no endpoint can return one. 10 attempts per 15 minutes.
 */
export const POST = withDb(async function POST(req: Request) {
  const { user, res } = await guard();
  if (res) return res;
  if (!allow(`password:${clientKey(req, user.id)}`, 10, 15 * 60_000)) {
    return NextResponse.json({ error: "Too many password attempts. Try again in a few minutes." }, { status: 429 });
  }
  const body = await readJson<{ currentPassword?: unknown; newPassword?: unknown }>(req);
  const result = changePassword(user.id, String(body.currentPassword ?? ""), String(body.newPassword ?? ""));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
  return NextResponse.json({ data: { ok: true } });
});
