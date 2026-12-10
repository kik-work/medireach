import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/data";
import { addReport, assignReports, deleteReport, getRoom, listReports, reviewReport, uploadReport } from "@/lib/services/appointment.service";
import { contentDisposition, readUpload } from "@/lib/uploads";
import type { Appointment } from "@/lib/types";
import { freshDb, PATIENT } from "./helpers";

const pdf = (body: string) => `data:application/pdf;base64,${Buffer.from(`%PDF-1.4 ${body}`).toString("base64")}`;
const file = (body = "one") => ({ fileName: `${body}.pdf`, fileData: pdf(body) });

let visit: Appointment;
const doctor = () => db.users.find((u) => u.id === visit.doctorId)!;
const patient = () => db.users.find((u) => u.id === PATIENT)!;

/** Assigns one test and returns its report. */
function assign(test = "CBC") {
  const r = assignReports(visit, doctor(), { tests: [test] });
  if (!r.ok) throw new Error(r.error);
  return r.value[0];
}

beforeEach(() => {
  freshDb();
  visit = db.appointments.find((a) => a.patientId === PATIENT && a.status === "approved")!;
  db.reports = [];
});

describe("assigning tests", () => {
  it("puts each test on the patient's side, once", () => {
    const r = assignReports(visit, doctor(), { tests: [" CBC ", "cbc", "", 7, "HbA1c"], instructions: "Fasting" });
    expect(r).toMatchObject({ ok: true, value: [{ testName: "CBC", status: "requested", instructions: "Fasting" }, { testName: "HbA1c", status: "requested" }] });
    expect(getRoom(visit).reports.map((x) => x.id)).toHaveLength(2);
    expect(new Set(listReports(visit.id).map((x) => x.id)).size).toBe(2);
    expect(assignReports(visit, doctor(), { tests: ["hba1c"] })).toMatchObject({ ok: false, status: 409 });
  });

  it("needs a test, a verified doctor and an approved visit", () => {
    expect(assignReports(visit, doctor(), { tests: [] })).toMatchObject({ ok: false, status: 422 });
    expect(assignReports(visit, doctor(), { tests: "CBC" })).toMatchObject({ ok: false, status: 422 });
    expect(assignReports(visit, { ...doctor(), status: "pending" }, { tests: ["CBC"] })).toMatchObject({ ok: false, status: 403 });
    for (const status of ["requested", "declined", "cancelled"] as const) {
      expect(assignReports({ ...visit, status }, doctor(), { tests: ["CBC"] })).toMatchObject({ ok: false, status: 409 });
    }
    expect(assignReports({ ...visit, status: "completed" }, doctor(), { tests: ["CBC"] }).ok).toBe(true);
  });

  it("can assign the same test again once it was uploaded", () => {
    expect(uploadReport(visit, assign().id, file()).ok).toBe(true);
    expect(assignReports(visit, doctor(), { tests: ["CBC"] }).ok).toBe(true);
  });
});

describe("the lifecycle of a report", () => {
  it("goes from assigned to uploaded, in review and checked", async () => {
    const report = assign();
    expect(reviewReport(visit, doctor(), report.id, { status: "checked" })).toMatchObject({ ok: false, status: 409 });

    expect(uploadReport(visit, report.id, file())).toMatchObject({ ok: true, value: { id: report.id, status: "uploaded", fileName: "one.pdf", fileType: "application/pdf" } });
    expect(String(await readUpload(report.id))).toContain("one");

    // The patient may swap the file until the doctor starts to read it.
    expect(uploadReport(visit, report.id, file("two")).ok).toBe(true);
    expect(String(await readUpload(report.id))).toContain("two");

    expect(reviewReport(visit, doctor(), report.id, { status: "reviewing" })).toMatchObject({ ok: true, value: { status: "reviewing" } });
    expect(uploadReport(visit, report.id, file("three"))).toMatchObject({ ok: false, status: 409 });

    expect(reviewReport(visit, doctor(), report.id, { status: "checked", doctorNote: " All fine " })).toMatchObject({ ok: true, value: { status: "checked", doctorNote: "All fine" } });
    expect(report.checkedAt).toBeTruthy();
    expect(uploadReport(visit, report.id, file("three"))).toMatchObject({ ok: false, status: 409 });
    expect(String(await readUpload(report.id))).toContain("two");
  });

  it("goes back to the patient when the doctor wants a better copy", () => {
    const report = assign();
    uploadReport(visit, report.id, file());
    expect(reviewReport(visit, doctor(), report.id, { status: "reupload", doctorNote: " " })).toMatchObject({ ok: false, status: 422 });
    expect(reviewReport(visit, doctor(), report.id, { status: "reupload", doctorNote: "Too blurry" }).ok).toBe(true);
    expect(uploadReport(visit, report.id, file("two"))).toMatchObject({ ok: true, value: { status: "uploaded", doctorNote: undefined } });
  });

  it("refuses unknown statuses, unknown reports and bad files", () => {
    const report = assign();
    uploadReport(visit, report.id, file());
    for (const status of ["requested", "uploaded", "done", undefined]) {
      expect(reviewReport(visit, doctor(), report.id, { status })).toMatchObject({ ok: false, status: 422 });
    }
    const other = db.appointments.find((a) => a.id !== visit.id)!;
    expect(reviewReport(other, doctor(), report.id, { status: "checked" })).toMatchObject({ ok: false, status: 404 });
    expect(uploadReport(other, report.id, file())).toMatchObject({ ok: false, status: 404 });
    expect(uploadReport(visit, report.id, { fileName: "x.pdf", fileData: `data:application/pdf;base64,${Buffer.from("<html>").toString("base64")}` })).toMatchObject({ ok: false, status: 422 });
    expect(report.fileName).toBe("one.pdf");
  });

  it("treats a report saved before the lifecycle as uploaded", () => {
    db.reports.push({ id: "rep-90", appointmentId: visit.id, patientId: PATIENT, fileName: "old.pdf", uploadedAt: "2026-01-01" });
    expect(reviewReport(visit, doctor(), "rep-90", { status: "checked" })).toMatchObject({ ok: true, value: { status: "checked" } });
  });
});

describe("removing a report", () => {
  it("lets the doctor take back a test only while it has no file", () => {
    const report = assign();
    uploadReport(visit, report.id, file());
    expect(deleteReport(visit, doctor(), report.id)).toMatchObject({ ok: false, status: 409 });
    expect(deleteReport(visit, doctor(), assign("HbA1c").id)).toMatchObject({ ok: true });
    expect(listReports(visit.id).map((r) => r.testName)).toEqual(["CBC"]);
  });

  it("lets the patient remove only their own, unread report", () => {
    expect(deleteReport(visit, patient(), assign().id)).toMatchObject({ ok: false, status: 403 });
    const own = addReport(visit, file());
    if (!own.ok) throw new Error(own.error);
    reviewReport(visit, doctor(), own.value.id, { status: "reviewing" });
    expect(deleteReport(visit, patient(), own.value.id)).toMatchObject({ ok: false, status: 409 });
    const second = addReport(visit, file("two"));
    if (!second.ok) throw new Error(second.error);
    expect(deleteReport(visit, patient(), second.value.id)).toMatchObject({ ok: true });
  });
});

describe("contentDisposition", () => {
  it("keeps header-safe text for any file name", () => {
    const value = contentDisposition("attachment", "রিপোর্ট \"1\".pdf");
    expect(() => new Headers({ "Content-Disposition": value })).not.toThrow();
    expect(value).toContain("filename*=UTF-8''%E0%A6%B0");
    expect(contentDisposition("inline", "cbc.pdf")).toBe("inline; filename=\"cbc.pdf\"; filename*=UTF-8''cbc.pdf");
  });
});
