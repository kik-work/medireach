import { db, nextId, save } from "@/lib/data";
import type { Refill, User } from "@/lib/types";
import { getMedicineById } from "./medicine.service";
import { placeOrder, type PlaceOrderResult } from "./order.service";
import { getPharmacy } from "./pharmacy.service";
import { addDays, today } from "./prescription.service";

export const listRefills = (patientId: string) => db.refills.filter((r) => r.patientId === patientId);
export const getRefill = (id: string) => db.refills.find((r) => r.id === id);

export type RefillInput = { medicineId?: string; pharmacyId?: string; quantity?: number; everyDays?: number; autoOrder?: boolean };

export function createRefill(patientId: string, input: RefillInput): { ok: true; refill: Refill } | { ok: false; error: string } {
  if (!input.medicineId || !getMedicineById(input.medicineId)) return { ok: false, error: "Choose a medicine." };
  if (getPharmacy(input.pharmacyId ?? "")?.status !== "verified") return { ok: false, error: "Choose a verified pharmacy." };
  const refill: Refill = {
    id: nextId("rf-", db.refills.map((r) => r.id)),
    patientId,
    medicineId: input.medicineId,
    pharmacyId: input.pharmacyId!,
    quantity: Math.max(1, Math.floor(Number(input.quantity)) || 1),
    everyDays: Math.min(365, Math.max(1, Math.floor(Number(input.everyDays)) || 30)),
    nextDate: "",
    active: true,
  };
  refill.nextDate = addDays(today(), refill.everyDays);
  if (input.autoOrder === true) {
    refill.autoOrder = true;
    requestApproval(refill);
  }
  db.refills.push(refill);
  save();
  return { ok: true, refill };
}

export function updateRefill(id: string, patch: { quantity?: number; everyDays?: number; pharmacyId?: string; active?: boolean; autoOrder?: boolean }) {
  const r = getRefill(id);
  if (!r) return undefined;
  if (patch.quantity !== undefined) r.quantity = Math.max(1, Math.floor(Number(patch.quantity)) || r.quantity);
  if (patch.everyDays !== undefined) r.everyDays = Math.min(365, Math.max(1, Math.floor(Number(patch.everyDays)) || r.everyDays));
  if (patch.pharmacyId && patch.pharmacyId !== r.pharmacyId && getPharmacy(patch.pharmacyId)?.status === "verified") {
    r.pharmacyId = patch.pharmacyId;
    // A new pharmacy has to accept automatic ordering itself.
    if (r.autoOrder) requestApproval(r);
  }
  if (typeof patch.active === "boolean") r.active = patch.active;
  if (typeof patch.autoOrder === "boolean") {
    if (patch.autoOrder !== Boolean(r.autoOrder)) {
      r.autoOrder = patch.autoOrder;
      if (patch.autoOrder) requestApproval(r);
      else {
        delete r.approval;
        delete r.approvalAt;
      }
    }
    // A fresh opt-in gets a fresh attempt today.
    delete r.lastRunAt;
    delete r.lastError;
  }
  save();
  return r;
}

/** Auto-order was switched on: the pharmacy has to accept it before orders are placed. */
function requestApproval(r: Refill) {
  r.approval = "pending";
  delete r.approvalAt;
}

export type DecideResult = { ok: true; refill: Refill } | { ok: false; error: string; code: 403 | 404 | 422 };

/**
 * The refill's pharmacy accepts or declines automatic ordering. Declining also switches auto-order
 * off, so the patient goes back to confirming each order. An accepted refill can still be declined
 * later, which stops it. Needs a verified pharmacist of that pharmacy.
 */
export function decideRefill(id: string, decision: "accepted" | "declined", actor: Pick<User, "role" | "pharmacyId" | "status">): DecideResult {
  const r = getRefill(id);
  if (!r) return { ok: false, error: "Refill not found.", code: 404 };
  if (actor.role !== "pharmacist" || r.pharmacyId !== actor.pharmacyId) return { ok: false, error: "Not a refill of your pharmacy.", code: 403 };
  if (actor.status !== "verified") return { ok: false, error: "Your account must be verified to handle refills.", code: 403 };
  if (getPharmacy(r.pharmacyId)?.status !== "verified") return { ok: false, error: "Your pharmacy must be verified to take refills.", code: 403 };
  if (!r.autoOrder) return { ok: false, error: "The patient has switched automatic ordering off.", code: 422 };
  r.approval = decision;
  r.approvalAt = today();
  if (decision === "declined") r.autoOrder = false;
  else {
    // Accepted: a refill that is already due gets its attempt now.
    delete r.lastRunAt;
    delete r.lastError;
  }
  save();
  return { ok: true, refill: r };
}

export function deleteRefill(id: string) {
  const before = db.refills.length;
  db.refills = db.refills.filter((r) => r.id !== id);
  save();
  return db.refills.length < before;
}

/** Places the refill order now and schedules the next one. */
export function orderRefillNow(id: string): PlaceOrderResult {
  const r = getRefill(id);
  if (!r) return { ok: false, error: "Refill not found." };
  const result = placeOrder(r.patientId, [{ medicineId: r.medicineId, pharmacyId: r.pharmacyId, quantity: r.quantity }], { refillId: r.id });
  if (result.ok) {
    r.nextDate = addDays(today(), r.everyDays);
    delete r.lastError;
    save();
  }
  return result;
}

export interface RefillRun {
  refillId: string;
  ok: boolean;
  orderId?: string;
  error?: string;
}

/**
 * Places the orders of due refills that have auto-order switched on and accepted by their pharmacy
 * (unpaid: the patient pays from My orders). Each order then goes through the pharmacy's normal queue: it confirms, packs and delivers.
 * Each refill is tried at most once a day: a failure (for example, the prescription for an
 * Rx medicine expired) is saved in `lastError` and shown to the patient, and tried again the
 * next day. Suspended patients are skipped.
 *
 * Runs from the hourly timer in src/instrumentation.ts and whenever the patient opens
 * their dashboard, so a due refill is placed even if the server slept through the timer.
 */
export function runDueRefills(opts: { patientId?: string; on?: string } = {}): RefillRun[] {
  const day = opts.on ?? today();
  const runs: RefillRun[] = [];
  for (const r of db.refills) {
    if (!r.active || !r.autoOrder || r.approval !== "accepted" || r.nextDate > day || r.lastRunAt === day) continue;
    if (opts.patientId && r.patientId !== opts.patientId) continue;
    const patient = db.users.find((u) => u.id === r.patientId);
    if (!patient || patient.status !== "verified") continue;

    r.lastRunAt = day;
    const result = placeOrder(r.patientId, [{ medicineId: r.medicineId, pharmacyId: r.pharmacyId, quantity: r.quantity }], { refillId: r.id });
    if (result.ok) {
      r.nextDate = addDays(day, r.everyDays);
      r.lastOrderId = result.orders[0].id;
      delete r.lastError;
      runs.push({ refillId: r.id, ok: true, orderId: r.lastOrderId });
    } else {
      r.lastError = result.blocked?.length ? `${result.error} (${result.blocked.join(", ")})` : result.error;
      runs.push({ refillId: r.id, ok: false, error: r.lastError });
    }
  }
  if (runs.length) save();
  return runs;
}
