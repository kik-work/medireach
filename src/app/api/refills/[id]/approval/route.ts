import { NextResponse } from "next/server";
import { guard, readJson } from "@/lib/auth";
import { decideRefill, runDueRefills } from "@/lib/services/refill.service";
import { withDb } from "@/lib/with-db";

/**
 * PATCH /api/refills/:id/approval { decision: "accepted" | "declined" }
 * The refill's pharmacy accepts or declines a patient's automatic refill orders.
 */
export const PATCH = withDb(async function PATCH(req: Request, ctx: RouteContext<"/api/refills/[id]/approval">) {
  const { user, res } = await guard("pharmacist");
  if (res) return res;
  const { decision } = await readJson<{ decision?: string }>(req);
  if (decision !== "accepted" && decision !== "declined") return NextResponse.json({ error: "Invalid decision." }, { status: 400 });

  const result = decideRefill((await ctx.params).id, decision, user);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.code });
  // A refill that is already due is ordered right away instead of waiting for the next timer run.
  if (decision === "accepted") runDueRefills({ patientId: result.refill.patientId });
  return NextResponse.json({ data: result.refill });
});
