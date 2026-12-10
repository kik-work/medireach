import { db } from "@/lib/data";
import type { DashboardData, DashUser } from "@/lib/dashboard-types";
import type { Refill, User } from "@/lib/types";
import { busySlots, listForUser } from "./appointment.service";
import { isMedicineLive } from "@/lib/rules";
import { listDirectory } from "./doctor.service";
import { listAllMedicines, listPendingMedicines, listSubmittedBy } from "./medicine.service";
import { listOrders } from "./order.service";
import { addStarterStock } from "./pharmacy.service";
import { runDueRefills } from "./refill.service";

const toDash = (u: User, withContact: boolean): DashUser => ({
  id: u.id,
  name: u.name,
  identifier: withContact ? u.email : "",
  role: u.role,
  status: u.status,
  registrationNo: u.registrationNo,
  city: u.city,
  pharmacyId: u.pharmacyId,
});

/** What a pharmacy needs to know about a refill sent to it: not why the patient's last automatic order failed. */
const forPharmacy = (r: Refill): Refill => ({
  id: r.id,
  patientId: r.patientId,
  medicineId: r.medicineId,
  pharmacyId: r.pharmacyId,
  quantity: r.quantity,
  everyDays: r.everyDays,
  nextDate: r.nextDate,
  active: r.active,
  autoOrder: r.autoOrder,
  approval: r.approval,
  approvalAt: r.approvalAt,
  lastOrderId: r.lastOrderId,
});

const consult = (doctorProfiles: DashboardData["doctorProfiles"], appointments: DashboardData["appointments"], busy: DashboardData["busy"]) => ({ doctorProfiles, appointments, busy });

/** Builds the data one signed-in user may see. Personal data of other users is never included. */
export function getDashboardData(me: User): DashboardData {
  // Place any automatic refill that fell due while the patient was away.
  if (me.role === "patient") runDueRefills({ patientId: me.id });
  if (me.role === "pharmacist") addStarterStock(me);
  const appointments = me.role === "patient" || me.role === "doctor" ? listForUser(me) : [];
  const base = {
    me: toDash(me, true),
    // Only approved medicines are live. Admin sees all; a doctor also gets the ones waiting for review.
    // A pharmacist gets only their own proposals that are not live yet.
    medicines: me.role === "admin" ? listAllMedicines() : db.medicines.filter(isMedicineLive),
    pendingMedicines: me.role === "doctor" ? listPendingMedicines() : me.role === "pharmacist" ? listSubmittedBy(me.id) : [],
    interactionCount: db.interactions.length,
  };

  switch (me.role) {
    case "patient":
      return {
        ...base,
        pharmacies: db.pharmacies.filter((p) => p.status === "verified"),
        stock: db.stock,
        // Verified doctors, plus any doctor of this patient's appointments (so names never go missing).
        users: db.users.filter((u) => u.role === "doctor" && (u.status === "verified" || appointments.some((a) => a.doctorId === u.id))).map((u) => toDash(u, false)),
        prescriptions: db.prescriptions.filter((r) => r.patientId === me.id),
        orders: listOrders({ patientId: me.id }),
        refills: db.refills.filter((r) => r.patientId === me.id),
        ...consult(listDirectory(), appointments, busySlots()),
      };

    case "doctor":
      return {
        ...base,
        pharmacies: [],
        stock: [],
        // Only verified patients can receive a prescription.
        users: db.users.filter((u) => u.role === "patient" && (u.status === "verified" || appointments.some((a) => a.patientId === u.id))).map((u) => toDash(u, false)),
        prescriptions: db.prescriptions.filter((r) => r.doctorId === me.id),
        orders: [],
        refills: [],
        ...consult(db.doctorProfiles.filter((p) => p.doctorId === me.id), appointments, busySlots(me.id)),
      };

    case "pharmacist": {
      const pharmacyId = me.pharmacyId ?? "";
      const orders = listOrders({ pharmacyId });
      // Automatic refills sent to this pharmacy (waiting for its answer, or accepted).
      const refills = db.refills.filter((r) => r.pharmacyId === pharmacyId && r.autoOrder).map(forPharmacy);
      const customerIds = new Set([...orders, ...refills].map((o) => o.patientId));
      return {
        ...base,
        pharmacies: db.pharmacies.filter((p) => p.id === pharmacyId),
        stock: db.stock.filter((s) => s.pharmacyId === pharmacyId),
        users: db.users.filter((u) => customerIds.has(u.id)).map((u) => toDash(u, false)),
        // Prescriptions of this pharmacy's customers, so Rx orders can be checked.
        prescriptions: db.prescriptions.filter((r) => customerIds.has(r.patientId)),
        orders,
        refills,
        ...consult([], [], []),
      };
    }

    case "admin":
      return {
        ...base,
        pharmacies: db.pharmacies,
        stock: db.stock,
        users: db.users.filter((u) => u.role !== "admin").map((u) => toDash(u, true)),
        prescriptions: db.prescriptions,
        orders: listOrders(),
        refills: db.refills,
        // Consultations are private health data, so admins see the doctor profiles only.
        ...consult(db.doctorProfiles, [], []),
      };
  }
}
