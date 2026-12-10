import { addDays, today } from "@/lib/rules";
import type { Appointment, AppointmentStatus, BusySlot, ChatMessage, ConsultMode, DoctorProfile, MedicalReport, OrderStatus, Prescription, ReportStatus } from "@/lib/types";

/** Consultation rules shared by the server and the dashboards. */
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Saturday to Thursday (Friday is the weekly off day). */
export const DEFAULT_DAYS = [6, 0, 1, 2, 3, 4];
export const DEFAULT_TIMES = ["10:00", "10:30", "11:00", "11:30", "17:00", "17:30", "18:00"];
/** Patients can book from today up to this many days ahead. */
export const BOOKING_DAYS = 14;

/** A slot is taken while the appointment is still open. */
export const ACTIVE_STATUSES: AppointmentStatus[] = ["requested", "approved", "rescheduled"];
export const isActive = (a: Pick<Appointment, "status">) => ACTIVE_STATUSES.includes(a.status);
/** Chat and video are open for approved visits. */
export const isLive = (a: Pick<Appointment, "status">) => a.status === "approved" || a.status === "rescheduled";

export const MODE_LABEL: Record<ConsultMode, string> = { video: "Video call", chat: "Chat" };

export const weekday = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`).getUTCDay();

/** "Tue 21 Oct" */
export const formatDay = (isoDate: string) => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  return `${DAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()} ${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" })}`;
};

export const bookableDates = (count = BOOKING_DAYS) => Array.from({ length: count }, (_, i) => addDays(today(), i));

/** Free start times of a doctor on one date. Empty on a day off or a date outside the booking window. */
export function freeSlots(profile: DoctorProfile, date: string, busy: BusySlot[]): string[] {
  if (date < today() || date > addDays(today(), BOOKING_DAYS - 1)) return [];
  if (!profile.days.includes(weekday(date))) return [];
  const taken = new Set(busy.filter((b) => b.doctorId === profile.doctorId && b.date === date).map((b) => b.time));
  return profile.times.filter((t) => !taken.has(t));
}

/** First free slot in the booking window, or null when the doctor is fully booked. */
export function nextSlot(profile: DoctorProfile, busy: BusySlot[]) {
  if (!profile.accepting) return null;
  for (const date of bookableDates()) {
    const [time] = freeSlots(profile, date, busy);
    if (time) return { date, time };
  }
  return null;
}

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  requested: "Waiting for upload",
  uploaded: "Uploaded",
  reviewing: "In review",
  checked: "Doctor checked",
  reupload: "Upload again",
};
/** The statuses a doctor can give a report once its file is there. */
export const REVIEW_STATUSES: ReportStatus[] = ["reviewing", "checked", "reupload"];

export const reportStatus = (r: Pick<MedicalReport, "status">): ReportStatus => r.status ?? "uploaded";
/** The patient still has to send a file: the test was just assigned, or the doctor wants a better copy. */
export const needsUpload = (r: Pick<MedicalReport, "status">) => r.status === "requested" || r.status === "reupload";
/** The patient can change the file until the doctor starts to read it. */
export const canUpload = (r: Pick<MedicalReport, "status">) => needsUpload(r) || reportStatus(r) === "uploaded";
export const reportTitle = (r: Pick<MedicalReport, "testName" | "fileName">) => r.testName ?? r.fileName ?? "Test report";

/** Tests and prescriptions can be written from the moment the visit is approved. */
export const canPrescribe = (a: Pick<Appointment, "status">) => isLive(a) || a.status === "completed";

/** Everything the consultation room shows, as sent by GET /api/appointments/:id. */
export interface RoomData {
  appointment: Appointment;
  messages: ChatMessage[];
  reports: MedicalReport[];
  prescriptions: Prescription[];
  /** true once the patient ordered a medicine from the linked prescription. */
  ordered: boolean;
  /** Status of that order. With several orders, one that is not delivered yet. */
  orderStatus?: OrderStatus;
}

export interface CareStep {
  label: string;
  /** "skipped" = this visit does not need the step. "current" = the first step that is still open. */
  state: "done" | "current" | "todo" | "skipped";
  /** Where the step stands, e.g. "Waiting for upload". */
  detail?: string;
}

const capital = (word: string) => word[0].toUpperCase() + word.slice(1);

/** Both people took part: each wrote in the chat, or each joined the video call. The doctor can also close the visit. */
function consultationHeld({ appointment: a, messages }: RoomData) {
  const both = (ids: string[]) => ids.includes(a.doctorId) && ids.includes(a.patientId);
  return a.status === "completed" || both(messages.map((m) => m.senderId)) || both(a.callJoined ?? []);
}

function reportsDetail(reports: MedicalReport[]) {
  if (reports.length === 1) return REPORT_STATUS_LABEL[reportStatus(reports[0])];
  const checked = reports.filter((r) => r.status === "checked").length;
  return checked === reports.length ? "All checked" : `${checked} of ${reports.length} checked`;
}

/** The five steps of one consultation. Always worked out from the room's records, so both sides see the same. */
export function careSteps(room: RoomData): CareStep[] {
  const { appointment: a, messages, reports, prescriptions } = room;
  const closed = a.status === "declined" || a.status === "cancelled";
  const held = consultationHeld(room);
  // A doctor who prescribes or closes the visit without any test did not need one.
  const noTests = reports.length === 0 && (prescriptions.length > 0 || a.status === "completed");

  const steps: { label: string; done: boolean; skipped?: boolean; detail?: string }[] = [
    { label: "Appointment booked", done: canPrescribe(a), detail: a.status === "requested" ? "Waiting for approval" : closed ? capital(a.status) : undefined },
    {
      label: "Video or chat consultation", done: held,
      detail: a.status === "completed" ? "Completed" : a.callActive ? "Call in progress" : !held && messages.length > 0 ? "Waiting for a reply" : undefined,
    },
    { label: "Test reports", done: reports.length > 0 && reports.every((r) => r.status === "checked"), skipped: noTests, detail: reports.length > 0 ? reportsDetail(reports) : noTests ? "Not needed" : undefined },
    { label: "Digital prescription", done: prescriptions.length > 0, detail: prescriptions.length > 1 ? `${prescriptions.length} issued` : undefined },
    { label: "Medicine order", done: room.ordered, detail: room.orderStatus && capital(room.orderStatus) },
  ];
  const current = closed ? -1 : steps.findIndex((s) => !s.done && !s.skipped);
  return steps.map(({ label, done, skipped, detail }, i) => ({ label, detail, state: done ? "done" : skipped ? "skipped" : i === current ? "current" : "todo" }));
}
