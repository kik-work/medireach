import { clearDb, db, dbMode } from "@/lib/data";
import { storageBytes } from "@/lib/data/mongo";
import { isMedicineLive } from "@/lib/rules";
import { clearUploadFiles } from "@/lib/uploads";
import { passwordMatches } from "./auth.service";

/** Storage on MongoDB Atlas's free plan. */
const STORAGE_LIMIT_BYTES = 512 * 1024 * 1024;

/** How full MongoDB is. `usedBytes` is null when the app does not use MongoDB or cannot read its size. */
export async function getStorageUsage() {
  const usedBytes = dbMode() === "mongo" ? await storageBytes().catch(() => null) : null;
  return { mode: dbMode(), usedBytes, limitBytes: STORAGE_LIMIT_BYTES };
}

/**
 * Deletes everything users added or changed, uploaded files included, so the app is back on the sample
 * data. Admin logins stay: without them a changed admin password would fall back to the public demo one.
 */
export function clearDatabase(adminId: string, password: string): { ok: true } | { ok: false; error: string } {
  if (!passwordMatches(adminId, password)) return { ok: false, error: "Your current password is not correct." };
  const admins = db.users.filter((u) => u.role === "admin").map((u) => u.id);
  clearDb({ users: admins, accounts: admins });
  clearUploadFiles();
  return { ok: true };
}

export function getPlatformStats() {
  return {
    medicines: db.medicines.filter(isMedicineLive).length,
    rareMedicines: db.medicines.filter((m) => isMedicineLive(m) && m.rare).length,
    medicinesAwaitingReview: db.medicines.filter((m) => m.review?.status === "pending").length,
    pharmacies: db.pharmacies.filter((p) => p.status === "verified").length,
    patients: db.users.filter((u) => u.role === "patient").length,
    doctors: db.users.filter((u) => u.role === "doctor" && u.status === "verified").length,
    orders: db.orders.length,
    revenue: db.orders.filter((o) => o.status !== "cancelled").reduce((s, o) => s + o.total, 0),
    pendingVerifications:
      db.users.filter((u) => u.status === "pending").length + db.pharmacies.filter((p) => p.status === "pending").length,
    prescriptionsAwaitingReview: db.prescriptions.filter((r) => r.uploaded && r.review?.status === "pending").length,
  };
}
