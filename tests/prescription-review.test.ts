import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/data";
import { prescribedMedicineIds, reviewPrescription } from "@/lib/services/prescription.service";
import type { PrescriptionReview } from "@/lib/types";
import { freshDb, PATIENT, prescribe } from "./helpers";

const admin = () => db.users.find((u) => u.role === "admin")!;
const upload = (status: PrescriptionReview["status"], fileType?: string) => prescribe(["m04"], { uploaded: true, doctorId: "", fileType, review: { status } });

beforeEach(freshDb);

describe("suspending an approved prescription", () => {
  it("locks its medicines until the admin approves it again", () => {
    const rx = upload("approved");
    expect(prescribedMedicineIds(PATIENT)).toEqual(["m04"]);

    expect(reviewPrescription(rx.id, admin(), "suspend", " Wrong dose ").ok).toBe(true);
    expect(rx.review).toMatchObject({ status: "suspended", note: "Wrong dose", reviewedBy: admin().id });
    expect(prescribedMedicineIds(PATIENT)).toEqual([]);

    // Works without a stored file: it was checked before the first approval.
    expect(reviewPrescription(rx.id, admin(), "approve", "").ok).toBe(true);
    expect(rx.review).toMatchObject({ status: "approved", note: undefined });
    expect(prescribedMedicineIds(PATIENT)).toEqual(["m04"]);
  });

  it("needs a reason, an admin and an approved copy", () => {
    const rx = upload("approved");
    expect(reviewPrescription(rx.id, admin(), "suspend", " ")).toMatchObject({ ok: false, status: 422 });
    expect(reviewPrescription(rx.id, db.users.find((u) => u.id === PATIENT)!, "suspend", "x")).toMatchObject({ ok: false, status: 403 });
    expect(rx.review?.status).toBe("approved");
    for (const status of ["pending", "rejected", "suspended"] as const) {
      expect(reviewPrescription(upload(status).id, admin(), "suspend", "x")).toMatchObject({ ok: false, status: 409 });
    }
    expect(reviewPrescription(prescribe(["m04"]).id, admin(), "suspend", "x")).toMatchObject({ ok: false, status: 404 });
  });

  it("still refuses a first approval when no file is stored", () => {
    expect(reviewPrescription(upload("pending").id, admin(), "approve", "")).toMatchObject({ ok: false, status: 422 });
  });
});
