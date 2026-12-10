import { NextResponse } from "next/server";
import { guard, readJson } from "@/lib/auth";
import { allow, clientKey } from "@/lib/rate-limit";
import { clearDatabase, getStorageUsage } from "@/lib/services/admin.service";
import { withDb } from "@/lib/with-db";

// Not under /api/admin: src/proxy.ts makes that path reachable from localhost only.

/** GET /api/database - admin only: how much MongoDB storage is used. */
export const GET = withDb(async function GET() {
  const { res } = await guard("admin");
  if (res) return res;
  return NextResponse.json({ data: await getStorageUsage() }, { headers: { "Cache-Control": "no-store" } });
});

/**
 * DELETE /api/database { currentPassword } - admin only: deletes everything users added or changed and goes
 * back to the sample data. Cannot be undone. 10 password attempts per 15 minutes.
 */
export const DELETE = withDb(async function DELETE(req: Request) {
  const { user, res } = await guard("admin");
  if (res) return res;
  if (!allow(`password:${clientKey(req, user.id)}`, 10, 15 * 60_000)) {
    return NextResponse.json({ error: "Too many password attempts. Try again in a few minutes." }, { status: 429 });
  }
  const body = await readJson<{ currentPassword?: unknown }>(req);
  const result = clearDatabase(user.id, String(body.currentPassword ?? ""));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
  return NextResponse.json({ data: { ok: true } });
});
