import { NextResponse } from "next/server";
import { readJson } from "@/lib/auth";
import { guardAppointment } from "@/lib/appointment-guard";
import { addReport, assignReports } from "@/lib/services/appointment.service";
import { withDb } from "@/lib/with-db";

/**
 * POST /api/appointments/:id/reports
 * - doctor { tests[], instructions? }: assigns tests. Each one waits for the patient's report.
 * - patient { fileName, fileData, note? }: attaches a report on their own. `fileData` is a data URL of a
 *   JPEG, PNG, WebP or PDF, up to 3 MB; the file is stored on the server.
 */
export const POST = withDb(async function POST(req: Request, ctx: RouteContext<"/api/appointments/[id]/reports">) {
  const g = await guardAppointment((await ctx.params).id, "patient", "doctor");
  if (g.res) return g.res;
  const body = await readJson(req);
  const result = g.user.role === "doctor" ? assignReports(g.appointment, g.user, body) : addReport(g.appointment, body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ data: result.value }, { status: 201 });
});
