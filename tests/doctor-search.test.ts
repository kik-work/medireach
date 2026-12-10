import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "@/lib/data";
import { bookAppointment } from "@/lib/services/appointment.service";
import { saveProfile } from "@/lib/services/doctor.service";
import { findDoctors } from "@/lib/services/triage.service";
import type { VerificationStatus } from "@/lib/types";
import { PATIENT } from "./helpers";

/** A doctor who signed up on the site, so not part of the sample data. */
function signedUpDoctor(status: VerificationStatus = "verified") {
  db.users.push({ id: "u-2", name: "Khairul Islam Kakon", email: "kakon@example.com", role: "doctor", city: "Khulna", status, registrationNo: "BMDC-1" });
}

beforeEach(() => resetDb());

describe("doctor search", () => {
  it.each(["dr lutfun", "Dr. Lutfun Nahar", "LUTF", "nahar paediatrics"])("finds a sample doctor by name: %s", (query) => {
    const r = findDoctors(query);
    expect(r.doctorIds).toEqual(["u-doc19"]);
    expect(r).toMatchObject({ fallback: false, matches: [] });
  });

  it("finds a signed-up doctor by name, with or without a profile", () => {
    signedUpDoctor();
    expect(findDoctors("dr kakon").doctorIds).toEqual(["u-2"]);
    expect(saveProfile("u-2", { specialty: "Cardiology" }).ok).toBe(true);
    expect(findDoctors("khairul cardiology").doctorIds).toEqual(["u-2"]);
  });

  it("never shows a doctor who is not verified", () => {
    signedUpDoctor("pending");
    expect(findDoctors("kakon")).toMatchObject({ doctorIds: [], fallback: true });
  });

  it("does not let a doctor without a profile be booked", () => {
    signedUpDoctor();
    expect(bookAppointment(PATIENT, { doctorId: "u-2", date: "2030-01-01", time: "10:00", reason: "Fever" })).toMatchObject({ ok: false });
  });

  it("finds doctors by specialty and city", () => {
    expect(findDoctors("cardiology chattogram").doctorIds).toEqual(["u-doc6"]);
  });

  it("keeps symptom search as it was", () => {
    const r = findDoctors("knee pain");
    expect(r.doctorIds).toEqual([]);
    expect(r.matches.map((m) => m.specialty)).toEqual(["Orthopaedics"]);
    expect(findDoctors("zzzz")).toMatchObject({ doctorIds: [], fallback: true });
    expect(findDoctors("dr")).toMatchObject({ doctorIds: [], fallback: true });
  });
});
