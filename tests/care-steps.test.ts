import { beforeEach, describe, expect, it } from "vitest";
import { careSteps } from "@/lib/consult";
import { db } from "@/lib/data";
import { act, addMessage, assignReports, deleteReport, getRoom, reviewReport, uploadReport } from "@/lib/services/appointment.service";
import { changeOrderStatus, placeOrder } from "@/lib/services/order.service";
import { createPrescription, deletePrescription } from "@/lib/services/prescription.service";
import type { Appointment, AppointmentStatus } from "@/lib/types";
import { freshDb, PATIENT, PHARMACY, setStock } from "./helpers";

let visit: Appointment;
const doctor = () => db.users.find((u) => u.id === visit.doctorId)!;
const patient = () => db.users.find((u) => u.id === PATIENT)!;
const file = { fileName: "cbc.pdf", fileData: `data:application/pdf;base64,${Buffer.from("%PDF-1.4").toString("base64")}` };

const steps = () => careSteps(getRoom(visit));
/** One letter per step: D(one), C(urrent), T(odo), S(kipped). */
const line = () => steps().map((s) => s.state[0].toUpperCase()).join("");
const details = () => steps().map((s) => s.detail);

const assign = (...tests: string[]) => {
  const r = assignReports(visit, doctor(), { tests });
  if (!r.ok) throw new Error(r.error);
  return r.value.map((x) => x.id);
};
const check = (id: string) => reviewReport(visit, doctor(), id, { status: "checked" });
const prescribe = () => createPrescription({ doctorId: visit.doctorId, patientId: PATIENT, diagnosis: "Test", items: [{ medicineId: "m01", dose: "1+0+1", days: 5 }], appointmentId: visit.id });
const talk = () => { addMessage(visit, PATIENT, "Hello"); addMessage(visit, visit.doctorId, "Hello"); };

beforeEach(() => {
  freshDb();
  visit = db.appointments.find((a) => a.patientId === PATIENT && a.status === "approved")!;
  db.reports = [];
  db.messages = [];
});

describe("the consultation tracker", () => {
  it("follows a visit from the request to the delivered order", () => {
    visit.status = "requested";
    expect(line()).toBe("CTTTT");
    expect(details()[0]).toBe("Waiting for approval");

    act(visit, doctor(), { action: "approve" });
    expect(line()).toBe("DCTTT");

    talk();
    expect(line()).toBe("DDCTT");

    const [cbc] = assign("CBC");
    expect(details()[2]).toBe("Waiting for upload");
    uploadReport(visit, cbc, file);
    expect(details()[2]).toBe("Uploaded");
    reviewReport(visit, doctor(), cbc, { status: "reviewing" });
    expect(details()[2]).toBe("In review");
    expect(line()).toBe("DDCTT");
    check(cbc);
    expect(line()).toBe("DDDCT");

    prescribe();
    expect(line()).toBe("DDDDC");

    setStock("m01", 20);
    expect(placeOrder(PATIENT, [{ medicineId: "m01", pharmacyId: PHARMACY, quantity: 1 }]).ok).toBe(true);
    expect(line()).toBe("DDDDD");
    expect(details()[4]).toBe("Placed");
    const order = db.orders.find((o) => o.patientId === PATIENT)!;
    order.status = "delivered";
    expect(details()[4]).toBe("Delivered");
  });

  it("counts the consultation once both people took part", () => {
    addMessage(visit, PATIENT, "Hello");
    expect(line()).toBe("DCTTT");
    expect(details()[1]).toBe("Waiting for a reply");
    addMessage(visit, visit.doctorId, "Hello");
    expect(line()).toBe("DDCTT");
  });

  it("counts a video call only when the other person joined", () => {
    act(visit, doctor(), { action: "start-call" });
    expect(line()).toBe("DCTTT");
    expect(details()[1]).toBe("Call in progress");
    act(visit, patient(), { action: "start-call" });
    act(visit, patient(), { action: "end-call" });
    expect(visit.callJoined).toEqual([visit.doctorId, PATIENT]);
    expect(line()).toBe("DDCTT");
    expect(details()[1]).toBeUndefined();
  });

  it("counts the consultation when the doctor closes the visit", () => {
    act(visit, doctor(), { action: "complete" });
    // No test was assigned, so the prescription is next.
    expect(line()).toBe("DDSCT");
    expect(details().slice(1, 3)).toEqual(["Completed", "Not needed"]);
  });

  it("skips the test step when the doctor prescribes without a test, and reopens it for a late one", () => {
    talk();
    prescribe();
    expect(line()).toBe("DDSDC");
    const [cbc] = assign("CBC");
    expect(line()).toBe("DDCDT");
    deleteReport(visit, doctor(), cbc);
    expect(line()).toBe("DDSDC");
  });

  it("waits until every report is checked", () => {
    talk();
    const ids = assign("CBC", "HbA1c");
    ids.forEach((id) => uploadReport(visit, id, file));
    check(ids[0]);
    expect(line()).toBe("DDCTT");
    expect(details()[2]).toBe("1 of 2 checked");
    check(ids[1]);
    expect(line()).toBe("DDDCT");
    expect(details()[2]).toBe("All checked");
    reviewReport(visit, doctor(), ids[1], { status: "reupload", doctorNote: "Blurry" });
    expect(line()).toBe("DDCTT");
  });

  it("steps back when a prescription is deleted or an order is cancelled", () => {
    talk();
    const rx = prescribe();
    setStock("m01", 20);
    placeOrder(PATIENT, [{ medicineId: "m01", pharmacyId: PHARMACY, quantity: 1 }]);
    expect(line()).toBe("DDSDD");
    const order = db.orders.find((o) => o.patientId === PATIENT)!;
    changeOrderStatus(order.id, "cancelled", patient());
    expect(order.status).toBe("cancelled");
    expect(line()).toBe("DDSDC");
    deletePrescription(rx.id);
    expect(line()).toBe("DDCTT");
  });

  it("highlights nothing on a closed visit", () => {
    for (const status of ["declined", "cancelled"] as AppointmentStatus[]) {
      visit.status = status;
      expect(line()).toBe("TTTTT");
    }
    expect(details()[0]).toBe("Cancelled");
  });
});
