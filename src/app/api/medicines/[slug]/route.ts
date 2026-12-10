import { NextResponse, type NextRequest } from "next/server";
import { guard, readJson } from "@/lib/auth";
import { cleanMedicine, cleanMedicineImage } from "@/lib/medicine-input";
import { deleteMedicine, findMedicine, getMedicineBySlug, resubmitMedicine, setMedicineImage, updateMedicine, type ReviewResult } from "@/lib/services/medicine.service";
import { withDb } from "@/lib/with-db";

/** GET /api/medicines/:slug - live (doctor-approved) medicines only. */
export const GET = withDb(async function GET(_req: NextRequest, ctx: RouteContext<"/api/medicines/[slug]">) {
  const { slug } = await ctx.params;
  const medicine = getMedicineBySlug(slug);
  if (!medicine) return NextResponse.json({ error: "Medicine not found" }, { status: 404 });
  return NextResponse.json({ data: medicine });
});

/**
 * PATCH /api/medicines/:slugOrId - admin edits a medicine (send the full record). A rejected one is sent for review again; a live one whose generic, ingredients, strength, form or Rx changed goes back to review.
 * A pharmacist can only fix their own rejected proposal and send it again.
 * `imageData`: a data URL replaces the picture, null removes it, absent keeps it.
 */
export const PATCH = withDb(async function PATCH(req: Request, ctx: RouteContext<"/api/medicines/[slug]">) {
  const { user, res } = await guard("admin", "pharmacist");
  if (res) return res;
  const { slug } = await ctx.params;
  const existing = findMedicine(slug);
  if (!existing) return NextResponse.json({ error: "Medicine not found" }, { status: 404 });
  const body = await readJson(req);
  const input = cleanMedicine(body);
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 422 });
  const image = cleanMedicineImage(body.imageData);
  if (!image.ok) return NextResponse.json({ error: image.error }, { status: 422 });
  const result: ReviewResult = user.role === "admin" ? { ok: true, value: updateMedicine(existing.id, input.value)! } : resubmitMedicine(user, existing.id, input.value);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  if (image.value !== undefined && !setMedicineImage(result.value, image.value)) {
    return NextResponse.json({ error: "The details were saved, but the picture could not be stored. Try again later." }, { status: 500 });
  }
  return NextResponse.json({ data: result.value });
});

/** DELETE /api/medicines/:slugOrId - admin removes a medicine and all pharmacy listings of it. */
export const DELETE = withDb(async function DELETE(_req: Request, ctx: RouteContext<"/api/medicines/[slug]">) {
  const { res } = await guard("admin");
  if (res) return res;
  const { slug } = await ctx.params;
  const existing = findMedicine(slug);
  if (!existing) return NextResponse.json({ error: "Medicine not found" }, { status: 404 });
  deleteMedicine(existing.id);
  return NextResponse.json({ data: null });
});
