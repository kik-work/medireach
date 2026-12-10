import type { DashboardData } from "@/lib/dashboard-types";

/** What waits for the admin. Shared by the menu badges, the overview and the admin pages. */
export const pendingDoctors = (d: DashboardData) => d.users.filter((u) => u.role === "doctor" && u.status === "pending");

/** Pharmacies whose licence, or whose pharmacist, still needs a decision. */
export const pendingPharmacies = (d: DashboardData) =>
  d.pharmacies.filter((p) => p.status === "pending" || d.users.some((u) => u.pharmacyId === p.id && u.status === "pending"));

export const pendingUploads = (d: DashboardData) => d.prescriptions.filter((r) => r.uploaded && r.review?.status === "pending");

/** Uploads the admin approved, and those whose approval the admin suspended. */
export const approvedUploads = (d: DashboardData) => d.prescriptions.filter((r) => r.uploaded && r.review?.status === "approved");
export const suspendedUploads = (d: DashboardData) => d.prescriptions.filter((r) => r.uploaded && r.review?.status === "suspended");
