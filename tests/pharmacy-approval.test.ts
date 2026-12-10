import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "@/lib/data";
import { getPharmacy, setPharmacyStatus } from "@/lib/services/pharmacy.service";
import type { VerificationStatus } from "@/lib/types";

const pharmacist = () => db.users.find((u) => u.role === "pharmacist")!;
const pharmacyId = () => pharmacist().pharmacyId!;

/** Puts the pharmacist and the pharmacy in these states, then approves the pharmacy. */
function approveFrom(pharmacistStatus: VerificationStatus, pharmacyStatus: VerificationStatus) {
  pharmacist().status = pharmacistStatus;
  getPharmacy(pharmacyId())!.status = pharmacyStatus;
  setPharmacyStatus(pharmacyId(), "verified");
  return { pharmacist: pharmacist().status, pharmacy: getPharmacy(pharmacyId())!.status };
}

beforeEach(() => resetDb());

describe("approving a pharmacy", () => {
  it("also approves the pharmacist who waits with it", () => {
    expect(approveFrom("pending", "pending")).toEqual({ pharmacist: "verified", pharmacy: "verified" });
    expect(approveFrom("pending", "rejected")).toEqual({ pharmacist: "verified", pharmacy: "verified" });
  });

  it("leaves a rejected or suspended pharmacist as they are", () => {
    expect(approveFrom("rejected", "pending").pharmacist).toBe("rejected");
    expect(approveFrom("suspended", "pending").pharmacist).toBe("suspended");
  });

  it("does not approve the pharmacist when a suspended pharmacy is reinstated", () => {
    expect(approveFrom("pending", "suspended")).toEqual({ pharmacist: "pending", pharmacy: "verified" });
  });

  it("does not touch pharmacists of other pharmacies", () => {
    const other = db.users.find((u) => u.role === "pharmacist" && u.pharmacyId !== pharmacyId())!;
    other.status = "pending";
    approveFrom("pending", "pending");
    expect(other.status).toBe("pending");
  });

  it("approves nobody when it is rejected", () => {
    pharmacist().status = "pending";
    getPharmacy(pharmacyId())!.status = "pending";
    setPharmacyStatus(pharmacyId(), "rejected");
    expect(pharmacist().status).toBe("pending");
  });
});
