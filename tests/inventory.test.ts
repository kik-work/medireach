import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "@/lib/data";
import { starterMedicineIds } from "@/lib/data/stock";
import { cleanMedicine, type MedicineReviewInput } from "@/lib/medicine-input";
import { getDashboardData } from "@/lib/services/dashboard.service";
import { resubmitMedicine, reviewMedicine, submitMedicine } from "@/lib/services/medicine.service";
import { getAvailability, removeStock, updateStock } from "@/lib/services/pharmacy.service";
import type { User } from "@/lib/types";

const NEW = "ph8";
const doctor = () => db.users.find((u) => u.role === "doctor" && u.status === "verified")!;
/** A verified pharmacist whose pharmacy has no listings. */
const pharmacist = () => db.users.find((u) => u.pharmacyId === NEW)!;
const listings = () => db.stock.filter((s) => s.pharmacyId === NEW);
const listing = (medicineId: string) => listings().find((s) => s.medicineId === medicineId);

const input = (extra: object = {}) => {
  const r = cleanMedicine({ brand: "Testol", generic: "Testamol", strength: "10 mg", form: "Tablet", manufacturer: "Acme", category: "Allergy", price: 5, ...extra });
  if (!r.ok) throw new Error(r.error);
  return r.value;
};
const review: MedicineReviewInput = { decision: "approve", note: "", description: "d", uses: ["u"], cautions: ["c"], sideEffects: [], interactions: [] };
function propose(extra: object = {}, by: User = pharmacist()) {
  const r = submitMedicine(by, input(extra));
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

beforeEach(() => {
  resetDb();
  pharmacist().status = "verified";
  db.pharmacies.find((p) => p.id === NEW)!.status = "verified";
});

describe("a new pharmacy's inventory", () => {
  it("starts with common medicines", () => {
    expect(listings()).toEqual([]);
    expect(getDashboardData(pharmacist()).stock.map((s) => s.medicineId)).toEqual(starterMedicineIds);
    expect(listings().every((s) => s.quantity > 0 && s.price > 0)).toBe(true);
  });

  it("gets them only once: a removed listing stays removed", () => {
    getDashboardData(pharmacist());
    removeStock(NEW, "m01");
    expect(getDashboardData(pharmacist()).stock.some((s) => s.medicineId === "m01")).toBe(false);
  });

  it("keeps what the pharmacist already listed", () => {
    updateStock(NEW, "m01", 3, 99);
    getDashboardData(pharmacist());
    expect(listing("m01")).toMatchObject({ quantity: 3, price: 99 });
    expect(listings().filter((s) => s.medicineId === "m01")).toHaveLength(1);
  });

  it("lists a proposal that was approved before approval did so, with quantity 0", () => {
    const m = propose();
    delete m.submittedQuantity;
    reviewMedicine(m.id, doctor(), review);
    expect(listing(m.id)).toBeUndefined();
    getDashboardData(pharmacist());
    expect(listing(m.id)).toMatchObject({ quantity: 0, price: 5 });
  });

  it("leaves a pharmacy that already sells them all as it is", () => {
    const other = db.users.find((u) => u.role === "pharmacist" && u.pharmacyId !== NEW)!;
    const before = structuredClone(db.stock);
    getDashboardData(other);
    expect(db.stock).toEqual(before);
  });
});

describe("a proposed medicine", () => {
  it("joins the pharmacist's inventory and the storefront when a doctor approves it", () => {
    const m = propose({ quantity: 25 });
    expect(listing(m.id)).toBeUndefined();
    reviewMedicine(m.id, doctor(), review);
    expect(listing(m.id)).toMatchObject({ quantity: 25, price: 5 });
    expect(getAvailability(m.id, "Dhaka").nearby.map((r) => r.pharmacy.id)).toEqual([NEW]);
    expect(m.submittedQuantity).toBeUndefined();
  });

  it("is not added when it is rejected; a corrected quantity counts after it is sent again", () => {
    const m = propose({ quantity: 25 });
    reviewMedicine(m.id, doctor(), { ...review, decision: "reject", note: "Fix it" });
    expect(listing(m.id)).toBeUndefined();
    resubmitMedicine(pharmacist(), m.id, input({ quantity: 40 }));
    reviewMedicine(m.id, doctor(), review);
    expect(listing(m.id)).toMatchObject({ quantity: 40 });
  });

  it("does not come back to the inventory when a later change is approved", () => {
    const m = propose({ quantity: 25 });
    reviewMedicine(m.id, doctor(), review);
    removeStock(NEW, m.id);
    m.review = { status: "pending" };
    reviewMedicine(m.id, doctor(), review);
    expect(listing(m.id)).toBeUndefined();
  });
});
