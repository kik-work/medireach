import type { Medicine, Order, OrderStatus, Prescription, Refill } from "@/lib/types";

/** Date and prescription rules shared by the server and the dashboards. */
export const VALID_DAYS = 30;

export const today = () => new Date().toISOString().slice(0, 10);

export function addDays(isoDate: string, days: number) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** A medicine is live (listed, orderable, prescribable) once a verified doctor approved it. */
export const isMedicineLive = (m: Pick<Medicine, "review">) => !m.review || m.review.status === "approved";

/** A doctor-issued prescription counts as soon as it exists; an uploaded copy only after an admin approved it. */
export const isPrescriptionApproved = (rx: Pick<Prescription, "uploaded" | "review">) => !rx.uploaded || rx.review?.status === "approved";

export const isPrescriptionValid = (rx: Prescription) => isPrescriptionApproved(rx) && rx.validUntil >= today();

export type PrescriptionState = "valid" | "expired" | "pending" | "rejected" | "suspended";

/** What the prescription badges show. Review state comes first: an unreviewed copy is never "valid". */
export function prescriptionState(rx: Prescription): PrescriptionState {
  if (rx.uploaded && rx.review?.status === "rejected") return "rejected";
  if (rx.uploaded && rx.review?.status === "suspended") return "suspended";
  if (!isPrescriptionApproved(rx)) return "pending";
  return rx.validUntil >= today() ? "valid" : "expired";
}

/** Medicine ids a patient may buy as Rx: items of their valid prescriptions (issued, or uploaded and approved). */
export const prescribedMedicineIds = (prescriptions: Prescription[], patientId: string) =>
  prescriptions.filter((r) => r.patientId === patientId && isPrescriptionValid(r)).flatMap((r) => r.items.map((i) => i.medicineId));

/**
 * May this patient buy an Rx-only medicine? "covered" = it is on a valid prescription of theirs,
 * "pending" = it is on a copy they uploaded that an admin has not checked yet, "none" = neither.
 */
export function rxAccess(prescriptions: Prescription[], patientId: string, medicineId: string): "covered" | "pending" | "none" {
  if (prescribedMedicineIds(prescriptions, patientId).includes(medicineId)) return "covered";
  const waiting = prescriptions.some((r) => r.patientId === patientId && prescriptionState(r) === "pending" && r.items.some((i) => i.medicineId === medicineId));
  return waiting ? "pending" : "none";
}

/** Where a patient uploads a prescription, with these medicines already filled in. */
export const uploadRxHref = (medicineIds: string[]) => `/patient/prescriptions?upload=1&medicines=${medicineIds.join(",")}`;

/** The next fulfilment step of an order. Delivered and cancelled orders have none. */
export const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  placed: "confirmed",
  "pre-order": "confirmed",
  confirmed: "packed",
  packed: "delivered",
};

export const isPaid = (o: Pick<Order, "payment">) => o.payment?.status === "paid";

/** The patient still has to pay this order. Nobody can move it forward until then. */
export const needsPayment = (o: Pick<Order, "payment" | "status">) => Boolean(NEXT_STATUS[o.status]) && !isPaid(o);

/** Does this amount pay the order in full? The tolerance absorbs floating-point sums of prices. */
export const coversTotal = (amount: number, total: number) => Math.abs(amount - total) < 0.005;

/**
 * Where a refill subscription stands:
 * - "manual": auto-order off, the patient confirms each order;
 * - "pending": auto-order on, waiting for the pharmacy to accept it;
 * - "ongoing": auto-order on and accepted, orders are placed on each due date;
 * - "declined": the pharmacy declined auto-order (which switched it off);
 * - "paused": the patient paused the subscription.
 */
export type RefillState = "manual" | "pending" | "ongoing" | "declined" | "paused";

export function refillState(r: Pick<Refill, "active" | "autoOrder" | "approval">): RefillState {
  if (!r.active) return "paused";
  if (r.autoOrder) return r.approval === "accepted" ? "ongoing" : "pending";
  return r.approval === "declined" ? "declined" : "manual";
}
