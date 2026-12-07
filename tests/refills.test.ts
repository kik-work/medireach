import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/lib/data";
import { addDays, today } from "@/lib/rules";
import { createRefill, decideRefill, runDueRefills, updateRefill } from "@/lib/services/refill.service";
import type { Refill } from "@/lib/types";
import { freshDb, PATIENT, PHARMACY, prescribe, setStock } from "./helpers";

const refill = (patch: Partial<Refill> = {}): Refill => {
  const r: Refill = { id: `rf-t${db.refills.length + 1}`, patientId: PATIENT, medicineId: "m01", pharmacyId: PHARMACY, quantity: 2, everyDays: 30, nextDate: today(), active: true, autoOrder: true, approval: "accepted", ...patch };
  db.refills.push(r);
  return r;
};

const pharmacist = { role: "pharmacist" as const, pharmacyId: PHARMACY, status: "verified" as const };

beforeEach(() => {
  freshDb();
  setStock("m01", 50);
  setStock("m12", 50);
});

describe("automatic refills", () => {
  it("places a due refill once and schedules the next one", () => {
    const r = refill();
    const runs = runDueRefills({ patientId: PATIENT });
    expect(runs).toEqual([expect.objectContaining({ refillId: r.id, ok: true })]);
    const order = db.orders.find((o) => o.id === r.lastOrderId)!;
    expect(order).toMatchObject({ refillId: r.id, patientId: PATIENT, payment: { method: "cod", status: "unpaid" } });
    expect(r.nextDate).toBe(addDays(today(), 30));
    expect(runDueRefills({ patientId: PATIENT })).toEqual([]);
  });

  it("leaves refills alone that are not due, paused, or without auto-order", () => {
    refill({ nextDate: addDays(today(), 1) });
    refill({ active: false });
    refill({ autoOrder: false });
    expect(runDueRefills()).toEqual([]);
  });

  it("does not order an Rx medicine without a prescription, and tries again only the next day", () => {
    const r = refill({ medicineId: "m12" });
    expect(runDueRefills()[0]).toMatchObject({ ok: false });
    expect(r.lastError).toMatch(/prescription/i);
    expect(r.nextDate).toBe(today());
    expect(runDueRefills()).toEqual([]);

    prescribe(["m12"]);
    expect(runDueRefills({ on: addDays(today(), 1) })[0]).toMatchObject({ ok: true });
    expect(r.lastError).toBeUndefined();
  });

  it("skips suspended patients", () => {
    refill();
    db.users.find((u) => u.id === PATIENT)!.status = "suspended";
    expect(runDueRefills()).toEqual([]);
  });

  it("waits for the pharmacy to accept before ordering", () => {
    const r = refill({ approval: "pending" });
    expect(runDueRefills()).toEqual([]);
    expect(decideRefill(r.id, "accepted", pharmacist)).toMatchObject({ ok: true });
    expect(r.approvalAt).toBe(today());
    expect(runDueRefills()[0]).toMatchObject({ refillId: r.id, ok: true });
    expect(db.orders.find((o) => o.id === r.lastOrderId)).toMatchObject({ status: "placed", refillId: r.id });
  });

  it("asks the pharmacy again whenever auto-order is switched on, or the pharmacy changes", () => {
    const r = refill({ autoOrder: false, approval: undefined });
    updateRefill(r.id, { autoOrder: true });
    expect(r.approval).toBe("pending");
    decideRefill(r.id, "accepted", pharmacist);
    updateRefill(r.id, { autoOrder: true });
    expect(r.approval).toBe("accepted");
    updateRefill(r.id, { autoOrder: false });
    expect(r.approval).toBeUndefined();

    const created = createRefill(PATIENT, { medicineId: "m01", pharmacyId: PHARMACY, autoOrder: true });
    expect(created.ok && created.refill).toMatchObject({ autoOrder: true, approval: "pending" });
  });

  it("a declined request switches auto-order off", () => {
    const r = refill({ approval: "pending" });
    expect(decideRefill(r.id, "declined", pharmacist)).toMatchObject({ ok: true });
    expect(r).toMatchObject({ autoOrder: false, approval: "declined" });
    expect(runDueRefills()).toEqual([]);
    expect(decideRefill(r.id, "accepted", pharmacist)).toMatchObject({ ok: false, code: 422 });
  });

  it("only a verified pharmacist of the refill's pharmacy can answer", () => {
    const r = refill({ approval: "pending" });
    expect(decideRefill(r.id, "accepted", { ...pharmacist, pharmacyId: "ph-other" })).toMatchObject({ ok: false, code: 403 });
    expect(decideRefill(r.id, "accepted", { ...pharmacist, status: "pending" })).toMatchObject({ ok: false, code: 403 });
    expect(decideRefill(r.id, "accepted", { ...pharmacist, role: "patient" })).toMatchObject({ ok: false, code: 403 });
    expect(r.approval).toBe("pending");
  });

  it("switching auto-order on clears an earlier failure so it is tried again today", () => {
    const r = refill({ medicineId: "m12" });
    runDueRefills();
    prescribe(["m12"]);
    updateRefill(r.id, { autoOrder: true });
    expect(runDueRefills()[0]).toMatchObject({ ok: true });
  });
});
