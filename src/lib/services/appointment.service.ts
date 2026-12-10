import { db, nextId, save } from "@/lib/data";
import { canPrescribe, canUpload, freeSlots, isActive, isLive, needsUpload, reportStatus, REVIEW_STATUSES, type RoomData } from "@/lib/consult";
import { today } from "@/lib/rules";
import { parseDataUrl, removeUpload, writeUpload } from "@/lib/uploads";
import type { Appointment, BusySlot, ChatMessage, ConsultMode, MedicalReport, ReportStatus, User } from "@/lib/types";
import { getProfile, listPublicProfiles } from "./doctor.service";

export type Result<T> = { ok: true; value: T } | { ok: false; error: string; status: number };
const fail = (error: string, status = 422): { ok: false; error: string; status: number } => ({ ok: false, error, status });

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Per appointment: so many reports the patient attaches, and so many tests the doctor assigns. */
const MAX_REPORTS = 10;

export const getAppointment = (id: string) => db.appointments.find((a) => a.id === id);

export const isParticipant = (a: Appointment, userId: string) => a.patientId === userId || a.doctorId === userId;

export const listForUser = (user: User) =>
  db.appointments
    .filter((a) => (user.role === "doctor" ? a.doctorId === user.id : a.patientId === user.id))
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));

/** Taken slots. `ignoreId` leaves one appointment out (used when it is being moved). */
export const busySlots = (doctorId?: string, ignoreId?: string): BusySlot[] =>
  db.appointments
    .filter((a) => isActive(a) && a.id !== ignoreId && (!doctorId || a.doctorId === doctorId))
    .map(({ doctorId, date, time }) => ({ doctorId, date, time }));

/** Checks that a doctor works at `date` `time` and the slot is free. */
function checkSlot(doctorId: string, date: string, time: string, ignoreId?: string): string | null {
  const profile = getProfile(doctorId);
  if (!profile) return "This doctor has no schedule yet.";
  if (!DATE_RE.test(date)) return "Choose a date.";
  if (!freeSlots(profile, date, busySlots(doctorId, ignoreId)).includes(time)) return "That time is not available. Pick another slot.";
  return null;
}

export interface BookInput { doctorId?: string; date?: string; time?: string; mode?: string; reason?: string }

export function bookAppointment(patientId: string, input: BookInput): Result<Appointment> {
  const doctor = listPublicProfiles().find((p) => p.doctorId === input.doctorId);
  if (!doctor) return fail("Choose a verified doctor.");
  if (!doctor.accepting) return fail(`This doctor is not taking appointments right now. Choose another ${doctor.specialty} doctor.`);
  const date = input.date ?? "";
  const time = input.time ?? "";
  const reason = (input.reason ?? "").trim().slice(0, 500);
  if (!reason) return fail("Tell the doctor why you want to consult.");
  const slotError = checkSlot(doctor.doctorId, date, time);
  if (slotError) return fail(slotError, 409);
  if (db.appointments.some((a) => a.patientId === patientId && isActive(a) && a.date === date && a.time === time)) {
    return fail("You already have an appointment at that time.", 409);
  }

  const appointment: Appointment = {
    id: nextId("ap-", db.appointments.map((a) => a.id)),
    patientId,
    doctorId: doctor.doctorId,
    date,
    time,
    mode: (input.mode === "chat" ? "chat" : "video") as ConsultMode,
    reason,
    status: "requested",
    createdAt: new Date().toISOString(),
  };
  db.appointments.push(appointment);
  save();
  return { ok: true, value: appointment };
}

export type AppointmentAction =
  | { action: "approve" | "decline"; note?: string }
  | { action: "complete" | "cancel" | "start-call" | "end-call" }
  | { action: "reschedule"; date?: string; time?: string; note?: string };

/** One entry point for every status change. The rules for each role live here. */
export function act(a: Appointment, user: User, body: AppointmentAction): Result<Appointment> {
  const isDoctor = user.role === "doctor" && a.doctorId === user.id;
  const isPatient = user.role === "patient" && a.patientId === user.id;
  const note = "note" in body ? body.note?.trim().slice(0, 300) || undefined : undefined;

  switch (body.action) {
    case "approve":
    case "decline":
      if (!isDoctor) return fail("Only the doctor can do this.", 403);
      if (user.status !== "verified") return fail("Your registration must be verified first.", 403);
      if (a.status !== "requested") return fail("This request was already answered.", 409);
      a.status = body.action === "approve" ? "approved" : "declined";
      a.doctorNote = note ?? (body.action === "decline" ? "The doctor cannot take this appointment. Please book another doctor." : undefined);
      break;

    case "reschedule": {
      if (!isDoctor) return fail("Only the doctor can do this.", 403);
      if (user.status !== "verified") return fail("Your registration must be verified first.", 403);
      if (!isActive(a)) return fail("This appointment is closed.", 409);
      const slotError = checkSlot(a.doctorId, body.date ?? "", body.time ?? "", a.id);
      if (slotError) return fail(slotError, 409);
      a.previous = { date: a.date, time: a.time };
      a.date = body.date!;
      a.time = body.time!;
      a.status = "rescheduled";
      a.doctorNote = note;
      break;
    }

    case "complete":
      if (!isDoctor) return fail("Only the doctor can do this.", 403);
      if (!isLive(a)) return fail("Only an approved appointment can be completed.", 409);
      a.status = "completed";
      a.callActive = false;
      break;

    case "cancel":
      if (!isPatient) return fail("Only the patient can cancel.", 403);
      if (!isActive(a)) return fail("This appointment is already closed.", 409);
      a.status = "cancelled";
      a.callActive = false;
      break;

    case "start-call":
    case "end-call":
      if (!isParticipant(a, user.id)) return fail("Not your appointment.", 403);
      if (!isLive(a)) return fail("The call opens after the doctor approves the appointment.", 409);
      a.callActive = body.action === "start-call";
      // Both sides send "start-call": one to ring, the other to join.
      if (a.callActive) a.callJoined = [...new Set([...(a.callJoined ?? []), user.id])];
      break;

    default:
      return fail("Unknown action.");
  }
  save();
  return { ok: true, value: a };
}

export const listMessages = (appointmentId: string) => db.messages.filter((m) => m.appointmentId === appointmentId);

export function addMessage(a: Appointment, senderId: string, rawText: string): Result<ChatMessage> {
  const text = rawText.trim().slice(0, 1000);
  if (!text) return fail("Type a message.");
  if (!isLive(a)) return fail("Chat is open while the appointment is approved.", 409);
  const message: ChatMessage = {
    id: nextId("msg-", db.messages.map((m) => m.id)),
    appointmentId: a.id,
    senderId,
    text,
    createdAt: new Date().toISOString(),
  };
  db.messages.push(message);
  save();
  return { ok: true, value: message };
}

export const listReports = (appointmentId: string) => db.reports.filter((r) => r.appointmentId === appointmentId);

export const getReport = (appointmentId: string, reportId: string) => db.reports.find((r) => r.id === reportId && r.appointmentId === appointmentId);

const isClosed = (a: Appointment) => a.status === "declined" || a.status === "cancelled";
const clean = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "");

export interface ReportFile { fileName?: unknown; fileData?: unknown; note?: unknown }

/** Stores the file (photo or PDF, checked by its first bytes) in .data/uploads/<report id> and marks the report as uploaded. */
function storeFile(a: Appointment, report: MedicalReport, input: ReportFile): Result<MedicalReport> {
  if (isClosed(a)) return fail("This appointment is closed.", 409);
  const fileName = clean(input.fileName, 120);
  if (!fileName) return fail("Attach a file.");
  const file = parseDataUrl(input.fileData);
  if (!file.ok) return fail(file.error);
  if (!writeUpload(report.id, file.bytes)) return fail("The file could not be saved. Try again.", 500);
  Object.assign(report, { fileName, fileType: file.type, note: clean(input.note, 200) || undefined, uploadedAt: today(), status: "uploaded", doctorNote: undefined } satisfies Partial<MedicalReport>);
  return { ok: true, value: report };
}

/** The patient attaches a report nobody asked for. */
export function addReport(a: Appointment, input: ReportFile): Result<MedicalReport> {
  if (listReports(a.id).filter((r) => !r.testName).length >= MAX_REPORTS) return fail(`You can attach up to ${MAX_REPORTS} reports.`);
  const result = storeFile(a, { id: nextId("rep-", db.reports.map((r) => r.id)), appointmentId: a.id, patientId: a.patientId }, input);
  if (!result.ok) return result;
  db.reports.push(result.value);
  save();
  return result;
}

/** The patient uploads the report of an assigned test, or replaces a file the doctor has not started to read. */
export function uploadReport(a: Appointment, reportId: string, input: ReportFile): Result<MedicalReport> {
  const report = getReport(a.id, reportId);
  if (!report) return fail("Report not found.", 404);
  if (!canUpload(report)) return fail("Your doctor has already started to read this report.", 409);
  const result = storeFile(a, report, input);
  if (result.ok) save();
  return result;
}

/** The doctor assigns tests. Each one waits on the patient's side until its report is uploaded. */
export function assignReports(a: Appointment, doctor: User, input: { tests?: unknown; instructions?: unknown }): Result<MedicalReport[]> {
  if (doctor.status !== "verified") return fail("Your registration must be verified first.", 403);
  if (!canPrescribe(a)) return fail("You can assign tests once the appointment is approved.", 409);
  const assigned = listReports(a.id).filter((r) => r.testName);
  const taken = new Set(assigned.filter(needsUpload).map((r) => r.testName!.toLowerCase()));
  const names = (Array.isArray(input.tests) ? input.tests : []).map((t) => clean(t, 80)).filter(Boolean);
  if (names.length === 0) return fail("Choose at least one test.");
  const fresh = names.filter((name) => {
    const key = name.toLowerCase();
    return !taken.has(key) && taken.add(key);
  });
  if (fresh.length === 0) return fail("The patient has already been asked for this test.", 409);
  if (assigned.length + fresh.length > MAX_REPORTS) return fail(`You can assign up to ${MAX_REPORTS} tests per appointment.`);
  const added = fresh.map((testName) => {
    const report: MedicalReport = {
      id: nextId("rep-", db.reports.map((r) => r.id)),
      appointmentId: a.id,
      patientId: a.patientId,
      status: "requested",
      testName,
      instructions: clean(input.instructions, 300) || undefined,
      requestedAt: today(),
    };
    db.reports.push(report);
    return report;
  });
  save();
  return { ok: true, value: added };
}

/** The doctor moves an uploaded report through its lifecycle: in review, checked, or upload again. */
export function reviewReport(a: Appointment, doctor: User, reportId: string, input: { status?: unknown; doctorNote?: unknown }): Result<MedicalReport> {
  if (doctor.status !== "verified") return fail("Your registration must be verified first.", 403);
  const report = getReport(a.id, reportId);
  if (!report) return fail("Report not found.", 404);
  const status = input.status as ReportStatus;
  if (!REVIEW_STATUSES.includes(status)) return fail("Choose in review, checked or upload again.");
  if (isClosed(a)) return fail("This appointment is closed.", 409);
  if (report.status === "requested") return fail("The patient has not uploaded this report yet.", 409);
  const doctorNote = clean(input.doctorNote, 300);
  if (status === "reupload" && !doctorNote) return fail("Tell the patient why a new copy is needed.");
  Object.assign(report, { status, doctorNote: doctorNote || undefined, checkedAt: status === "checked" ? today() : undefined } satisfies Partial<MedicalReport>);
  save();
  return { ok: true, value: report };
}

/** The patient removes a report they attached on their own; the doctor takes back a test that has no file yet. */
export function deleteReport(a: Appointment, user: User, reportId: string): Result<null> {
  const report = getReport(a.id, reportId);
  if (!report) return fail("Report not found.", 404);
  if (user.role === "doctor") {
    if (report.status !== "requested") return fail("Only a test the patient has not uploaded yet can be taken back.", 409);
  } else {
    if (report.testName) return fail("Your doctor asked for this report, so it cannot be removed.", 403);
    if (reportStatus(report) === "reviewing" || reportStatus(report) === "checked") return fail("Your doctor has already read this report.", 409);
  }
  db.reports = db.reports.filter((r) => r !== report);
  if (report.fileType) removeUpload(report.id);
  save();
  return { ok: true, value: null };
}

/** Everything the consultation room shows. `ordered` = the patient ordered a medicine from a linked prescription after it was issued. */
export function getRoom(a: Appointment): RoomData {
  const prescriptions = db.prescriptions.filter((r) => r.appointmentId === a.id);
  const orders = db.orders.filter((o) => o.patientId === a.patientId && o.status !== "cancelled"
    && prescriptions.some((rx) => o.createdAt >= rx.issuedAt && o.lines.some((l) => rx.items.some((i) => i.medicineId === l.medicineId))));
  return {
    appointment: a,
    messages: listMessages(a.id),
    reports: listReports(a.id),
    prescriptions,
    ordered: orders.length > 0,
    orderStatus: (orders.find((o) => o.status !== "delivered") ?? orders[0])?.status,
  };
}
