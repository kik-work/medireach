import { NextResponse } from "next/server";
import { guard, readJson } from "@/lib/auth";
import { payOrder } from "@/lib/services/order.service";
import { withDb } from "@/lib/with-db";

/** POST /api/orders/:id/pay { amount } - the patient pays their own unpaid order (simulated). The amount must be the order total. */
export const POST = withDb(async function POST(req: Request, ctx: RouteContext<"/api/orders/[id]/pay">) {
  const { user, res } = await guard("patient");
  if (res) return res;
  if (user.status !== "verified") return NextResponse.json({ error: "Your account is suspended." }, { status: 403 });
  const { amount } = await readJson<{ amount?: unknown }>(req);

  const result = payOrder((await ctx.params).id, amount, user.id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.code });
  return NextResponse.json({ data: result.order });
});
