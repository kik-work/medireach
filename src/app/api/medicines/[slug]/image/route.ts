import { NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { isMedicineLive } from "@/lib/rules";
import { findMedicine, readMedicineImage } from "@/lib/services/medicine.service";
import { withDb } from "@/lib/with-db";

/**
 * GET /api/medicines/:slugOrId/image - the uploaded picture of a medicine.
 * Public while the medicine is live; otherwise only signed-in users see it.
 */
export const GET = withDb(async function GET(_req: Request, ctx: RouteContext<"/api/medicines/[slug]/image">) {
  const medicine = findMedicine((await ctx.params).slug);
  const live = medicine && isMedicineLive(medicine);
  if (medicine && !live) {
    const { res } = await guard();
    if (res) return res;
  }
  const bytes = medicine ? await readMedicineImage(medicine) : null;
  if (!medicine?.image || !bytes) return NextResponse.json({ error: "No picture is stored for this medicine." }, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": medicine.image.type,
      // Each new picture gets a new address (see medicineImage), so a cached copy never goes stale.
      "Cache-Control": live ? "public, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
