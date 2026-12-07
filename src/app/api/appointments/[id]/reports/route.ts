import { NextResponse } from "next/server";
import { readJson } from "@/lib/auth";
import { guardAppointment } from "@/lib/appointment-guard";
import { addReport } from "@/lib/services/appointment.service";
import { withDb } from "@/lib/with-db";

/**
 * POST /api/appointments/:id/reports { fileName, fileData, note? } - the patient attaches a test report.
 * `fileData` is a data URL of a JPEG, PNG, WebP or PDF, up to 3 MB; the file is stored on the server.
 */
export const POST = withDb(async function POST(req: Request, ctx: RouteContext<"/api/appointments/[id]/reports">) {
  const g = await guardAppointment((await ctx.params).id, "patient");
  if (g.res) return g.res;
  const result = addReport(g.appointment, await readJson<{ fileName?: string; fileData?: string; note?: string }>(req));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ data: result.value }, { status: 201 });
});
