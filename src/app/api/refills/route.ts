import { NextResponse } from "next/server";
import { guard, readJson } from "@/lib/auth";
import { createRefill, listRefills, runDueRefills, type RefillInput } from "@/lib/services/refill.service";
import { withDb } from "@/lib/with-db";

/** GET /api/refills - the patient's refill subscriptions. */
export const GET = withDb(async function GET() {
  const { user, res } = await guard("patient");
  if (res) return res;
  runDueRefills({ patientId: user.id });
  return NextResponse.json({ data: listRefills(user.id) }, { headers: { "Cache-Control": "no-store" } });
});

/** POST /api/refills { medicineId, pharmacyId, quantity, everyDays, autoOrder? } - subscribe to a chronic-medicine refill. Auto-order waits for the pharmacy to accept. */
export const POST = withDb(async function POST(req: Request) {
  const { user, res } = await guard("patient");
  if (res) return res;
  const result = createRefill(user.id, await readJson<RefillInput>(req));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 422 });
  return NextResponse.json({ data: result.refill }, { status: 201 });
});
