import { NextResponse, type NextRequest } from "next/server";
import { guard, readJson } from "@/lib/auth";
import { cleanMedicine, cleanMedicineImage } from "@/lib/medicine-input";
import { addMedicine, deleteMedicine, listMedicines, setMedicineImage, submitMedicine, type ReviewResult } from "@/lib/services/medicine.service";
import { withDb } from "@/lib/with-db";

/** GET /api/medicines?q=&category=&rx=rx|otc&rare=1 - live (doctor-approved) medicines only. */
export const GET = withDb(async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const rx = p.get("rx");
  const data = listMedicines({
    q: p.get("q") ?? undefined,
    category: p.get("category") ?? undefined,
    rx: rx === "rx" || rx === "otc" ? rx : undefined,
    rareOnly: p.get("rare") === "1",
  });
  return NextResponse.json({ count: data.length, data });
});

/**
 * POST /api/medicines - an admin or a verified pharmacist adds a medicine.
 * It stays hidden until a verified doctor reviews and approves it. A pharmacist's proposal is tied to their account.
 * Optional `imageData`: a picture as a data URL ("data:image/jpeg;base64,…").
 */
export const POST = withDb(async function POST(req: Request) {
  const { user, res } = await guard("admin", "pharmacist");
  if (res) return res;
  const body = await readJson(req);
  const input = cleanMedicine(body);
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 422 });
  const image = cleanMedicineImage(body.imageData);
  if (!image.ok) return NextResponse.json({ error: image.error }, { status: 422 });
  const result: ReviewResult = user.role === "admin" ? { ok: true, value: addMedicine(input.value) } : submitMedicine(user, input.value);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  if (image.value && !setMedicineImage(result.value, image.value)) {
    deleteMedicine(result.value.id);
    return NextResponse.json({ error: "The picture could not be stored. Try again later." }, { status: 500 });
  }
  return NextResponse.json({ data: result.value }, { status: 201 });
});
