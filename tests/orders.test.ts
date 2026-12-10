import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/data";
import { addDays, rxAccess, today } from "@/lib/rules";
import { changeOrderStatus, payOrder, placeOrder } from "@/lib/services/order.service";
import { freshDb, PATIENT, PHARMACY, prescribe, setStock, stockOf } from "./helpers";

const patient = () => db.users.find((u) => u.id === PATIENT)!;
const pharmacist = () => db.users.find((u) => u.role === "pharmacist" && u.pharmacyId === PHARMACY)!;
const admin = () => db.users.find((u) => u.role === "admin")!;
const line = (medicineId: string, quantity = 1, pharmacyId = PHARMACY) => ({ medicineId, pharmacyId, quantity });

beforeEach(() => {
  freshDb();
  setStock("m01", 50, 12);
  setStock("m12", 5, 18);
});

describe("prescription bridge (Rx gating)", () => {
  it("blocks an Rx-only medicine without a prescription", () => {
    const r = placeOrder(PATIENT, [line("m12")]);
    expect(r).toMatchObject({ ok: false, blocked: ["Warf"] });
    expect(stockOf("m12")).toBe(5);
  });

  it("allows it with a valid doctor prescription", () => {
    prescribe(["m12"]);
    expect(placeOrder(PATIENT, [line("m12")]).ok).toBe(true);
  });

  it("does not accept an expired prescription or an unreviewed upload", () => {
    prescribe(["m12"], { validUntil: addDays(today(), -1) });
    prescribe(["m12"], { uploaded: true, doctorId: "", review: { status: "pending" } });
    expect(placeOrder(PATIENT, [line("m12")]).ok).toBe(false);
  });

  it("needs this very medicine on the patient's own prescription", () => {
    prescribe(["m01", "m13"]);
    prescribe(["m12"], { patientId: "u-someone-else" });
    expect(placeOrder(PATIENT, [line("m12")])).toMatchObject({ ok: false, blocked: ["Warf"] });
  });

  it("accepts an uploaded copy once an admin approved it", () => {
    prescribe(["m12"], { uploaded: true, doctorId: "", review: { status: "approved" } });
    expect(placeOrder(PATIENT, [line("m12")]).ok).toBe(true);
  });

  it("refuses the whole cart when one Rx medicine in it is not prescribed", () => {
    expect(placeOrder(PATIENT, [line("m01"), line("m12")])).toMatchObject({ ok: false, blocked: ["Warf"] });
    expect(stockOf("m01")).toBe(50);
  });

  it("tells covered, waiting and missing medicines apart", () => {
    prescribe(["m12"]);
    prescribe(["m13"], { uploaded: true, doctorId: "", review: { status: "pending" } });
    prescribe(["m14"], { uploaded: true, doctorId: "", review: { status: "rejected" } });
    expect(["m12", "m13", "m14", "m15"].map((id) => rxAccess(db.prescriptions, PATIENT, id))).toEqual(["covered", "pending", "none", "none"]);
  });

  it("sells over-the-counter medicines without a prescription", () => {
    expect(placeOrder(PATIENT, [line("m01", 2)]).ok).toBe(true);
  });

  it("refuses a pharmacy that is not verified", () => {
    setStock("m01", 10, 12, "ph8");
    expect(placeOrder(PATIENT, [line("m01", 1, "ph8")])).toMatchObject({ ok: false });
  });
});

describe("stock, pre-orders and status", () => {
  it("takes stock at placement and puts it back on cancel", () => {
    const r = placeOrder(PATIENT, [line("m01", 3)]);
    if (!r.ok) throw new Error(r.error);
    expect(r.orders[0]).toMatchObject({ status: "placed", total: 36, reserved: true });
    expect(stockOf("m01")).toBe(47);
    expect(changeOrderStatus(r.orders[0].id, "cancelled", patient()).ok).toBe(true);
    expect(stockOf("m01")).toBe(50);
  });

  it("makes a pre-order when the pharmacy cannot cover the quantity", () => {
    const r = placeOrder(PATIENT, [line("m01", 999)]);
    if (!r.ok) throw new Error(r.error);
    expect(r.orders[0]).toMatchObject({ status: "pre-order", reserved: false });
    expect(stockOf("m01")).toBe(50);
  });

  it("splits a cart into one order per pharmacy", () => {
    setStock("m01", 10, 11, "ph1");
    const r = placeOrder(PATIENT, [line("m01", 1), line("m01", 1, "ph1")]);
    expect(r.ok && r.orders.map((o) => o.pharmacyId).sort()).toEqual(["ph1", "ph3"]);
  });

  it.each([["pharmacist", pharmacist], ["admin", admin]])("%s moves a paid order one step at a time; the patient cannot", (_role, staff) => {
    const r = placeOrder(PATIENT, [line("m01")]);
    if (!r.ok) throw new Error(r.error);
    const id = r.orders[0].id;
    payOrder(id, 12, PATIENT);
    expect(changeOrderStatus(id, "packed", staff())).toMatchObject({ ok: false, code: 422 });
    expect(changeOrderStatus(id, "confirmed", patient())).toMatchObject({ ok: false, code: 422 });
    for (const step of ["confirmed", "packed", "delivered"] as const) expect(changeOrderStatus(id, step, staff()).ok).toBe(true);
    expect(changeOrderStatus(id, "cancelled", admin())).toMatchObject({ ok: false, code: 422 });
  });

  it("the patient cannot cancel once the pharmacy confirmed", () => {
    const r = placeOrder(PATIENT, [line("m01")]);
    if (!r.ok) throw new Error(r.error);
    // Orders confirmed before payments were required can still be unpaid.
    db.orders.find((o) => o.id === r.orders[0].id)!.status = "confirmed";
    expect(changeOrderStatus(r.orders[0].id, "cancelled", patient()).ok).toBe(false);
  });
});

describe("simulated payment", () => {
  it("an order waits for the patient's payment before anyone can move it forward", () => {
    const r = placeOrder(PATIENT, [line("m01", 2)]);
    if (!r.ok) throw new Error(r.error);
    const order = r.orders[0];
    expect(order.payment).toEqual({ method: "cod", status: "unpaid" });
    for (const staff of [pharmacist(), admin()]) expect(changeOrderStatus(order.id, "confirmed", staff)).toMatchObject({ ok: false, code: 422 });

    for (const amount of [0, 23, 25, -24, "24", undefined, NaN]) expect(payOrder(order.id, amount, PATIENT)).toMatchObject({ ok: false, code: 422 });
    expect(payOrder(order.id, 24, "u-pat2")).toMatchObject({ ok: false, code: 403 });
    expect(order.payment!.status).toBe("unpaid");

    expect(payOrder(order.id, 24, PATIENT).ok).toBe(true);
    expect(order).toMatchObject({ status: "placed", payment: { status: "paid" } });
    expect(payOrder(order.id, 24, PATIENT)).toMatchObject({ ok: false, code: 422 });
    expect(changeOrderStatus(order.id, "confirmed", admin()).ok).toBe(true);
  });

  it("the patient can cancel only before paying; staff cancel a paid order with a refund", () => {
    const r = placeOrder(PATIENT, [line("m01"), line("m01", 1, "ph1")]);
    if (!r.ok) throw new Error(r.error);
    const [a, b] = r.orders;
    payOrder(a.id, a.total, PATIENT);
    expect(changeOrderStatus(a.id, "cancelled", patient())).toMatchObject({ ok: false, code: 422 });
    expect(a).toMatchObject({ status: "placed", payment: { status: "paid" } });
    expect(changeOrderStatus(b.id, "cancelled", patient()).ok).toBe(true);
    expect(changeOrderStatus(a.id, "cancelled", admin()).ok).toBe(true);
    expect(a.payment!.status).toBe("refunded");
    expect(payOrder(b.id, b.total, PATIENT)).toMatchObject({ ok: false, code: 422 });
  });

  it("a card is charged at once, masked, and refunded when the admin cancels", () => {
    const r = placeOrder(PATIENT, [line("m01")], { payment: { method: "card", account: "4242 4242 4242 4242", expiry: "12/99" } });
    if (!r.ok) throw new Error(r.error);
    const p = r.orders[0].payment!;
    expect(p).toMatchObject({ method: "card", status: "paid", account: "4242" });
    expect(p.ref).toMatch(/^SIM-CD-/);
    expect(JSON.stringify(db.orders)).not.toContain("4242424242424242");
    changeOrderStatus(r.orders[0].id, "cancelled", admin());
    expect(db.orders.find((o) => o.id === r.orders[0].id)!.payment!.status).toBe("refunded");
  });

  it("rejects bad or declined payments before any stock moves", () => {
    const cases = [
      { method: "card", account: "4242 4242 4242 4241", expiry: "12/99" }, // fails Luhn
      { method: "card", account: "4242 4242 4242 4242", expiry: "01/20" }, // expired
      { method: "card", account: "4000 0000 0000 0002", expiry: "12/99" }, // test decline
      { method: "bkash", account: "12345" },
      { method: "bkash", account: "01710000000" }, // test decline
      { method: "crypto" },
    ];
    for (const payment of cases) expect(placeOrder(PATIENT, [line("m01")], { payment }).ok).toBe(false);
    expect(stockOf("m01")).toBe(50);
    expect(db.orders.filter((o) => o.patientId === PATIENT)).toEqual([]);
  });

  it("bKash pays each pharmacy's order with its own reference", () => {
    setStock("m01", 10, 11, "ph1");
    const r = placeOrder(PATIENT, [line("m01"), line("m01", 1, "ph1")], { payment: { method: "bkash", account: "01712345678" } });
    if (!r.ok) throw new Error(r.error);
    const refs = r.orders.map((o) => o.payment!.ref);
    expect(r.orders.every((o) => o.payment!.status === "paid" && o.payment!.account === "5678")).toBe(true);
    expect(new Set(refs).size).toBe(2);
  });
});
