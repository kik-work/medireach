import { NextResponse } from "next/server";
import { readJson } from "@/lib/auth";
import { guardAppointment } from "@/lib/appointment-guard";
import { deleteReport, getReport, reviewReport, uploadReport } from "@/lib/services/appointment.service";
import { contentDisposition, readUpload } from "@/lib/uploads";
import { withDb } from "@/lib/with-db";

type Ctx = RouteContext<"/api/appointments/[id]/reports/[reportId]">;

/** GET /api/appointments/:id/reports/:reportId - the stored file (?download=1 saves it). Only the patient and the doctor of the appointment. */
export const GET = withDb(async function GET(req: Request, ctx: Ctx) {
  const { id, reportId } = await ctx.params;
  const g = await guardAppointment(id, "patient", "doctor");
  if (g.res) return g.res;
  const report = getReport(id, reportId);
  const bytes = report?.fileType ? await readUpload(report.id) : null;
  if (!report || !bytes) return NextResponse.json({ error: "No file is stored for this report." }, { status: 404 });
  const download = new URL(req.url).searchParams.get("download") === "1";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": report.fileType!,
      "Content-Disposition": contentDisposition(download ? "attachment" : "inline", report.fileName ?? report.id),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

/**
 * PATCH /api/appointments/:id/reports/:reportId
 * - doctor { status: reviewing | checked | reupload, doctorNote? }: updates the report's status.
 * - patient { fileName, fileData, note? }: uploads the report of an assigned test, or a better copy.
 */
export const PATCH = withDb(async function PATCH(req: Request, ctx: Ctx) {
  const { id, reportId } = await ctx.params;
  const g = await guardAppointment(id, "patient", "doctor");
  if (g.res) return g.res;
  const body = await readJson(req);
  const result = g.user.role === "doctor" ? reviewReport(g.appointment, g.user, reportId, body) : uploadReport(g.appointment, reportId, body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ data: result.value });
});

/** DELETE /api/appointments/:id/reports/:reportId - the patient removes a report they attached; the doctor takes back a test without a file. */
export const DELETE = withDb(async function DELETE(_req: Request, ctx: Ctx) {
  const { id, reportId } = await ctx.params;
  const g = await guardAppointment(id, "patient", "doctor");
  if (g.res) return g.res;
  const result = deleteReport(g.appointment, g.user, reportId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ data: null });
});
