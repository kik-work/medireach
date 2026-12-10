"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarCheck, ClipboardCheck, FileCheck, FilePlus, FileText, LayoutDashboard, Package, Pill, Repeat, Search, ShoppingCart, Sparkles, Stethoscope, Store, UserRound, Warehouse,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { AdminLogin } from "@/components/auth/admin-login";
import { useCart } from "@/components/cart/cart-provider";
import { DashboardDataProvider, useDashboardData, type DashboardData } from "@/components/dashboard/data-provider";
import { DecisionProvider } from "@/components/dashboard/decision-dialog";
import { DashboardShell, type NavGroup } from "@/components/layout/dashboard-shell";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/constants";
import { isLive } from "@/lib/consult";
import { addDays, isPaid, needsPayment, NEXT_STATUS, today } from "@/lib/rules";
import { pendingDoctors, pendingPharmacies, pendingUploads } from "@/lib/verifications";
import type { Session } from "@/lib/session";
import type { Role } from "@/lib/types";

/** Live numbers the menu shows beside its links. */
interface Counts {
  cart: number;
}

/** Menu per role. `tab` puts the link in the phone tab bar; `badge` counts what is waiting there. */
const NAV: Record<Role, (d: DashboardData, c: Counts) => NavGroup[]> = {
  patient: (d, c) => [
    { items: [{ href: "/patient", label: "Dashboard", icon: LayoutDashboard, tab: "Home" }] },
    {
      title: "Care",
      items: [
        { href: "/patient/doctors", label: "Find a doctor", icon: Stethoscope },
        { href: "/patient/appointments", label: "My appointments", icon: CalendarCheck, tab: "Visits", badge: d.appointments.filter(isLive).length },
        { href: "/patient/prescriptions", label: "My prescriptions", icon: FileText },
        { href: "/patient/refills", label: "Refills", icon: Repeat, badge: d.refills.filter((r) => r.active && r.nextDate <= addDays(today(), 7)).length },
      ],
    },
    {
      title: "Medicines",
      items: [
        { href: "/medicines", label: "Find medicine", icon: Search, tab: "Medicine" },
        { href: "/medicines?rare=1", label: "Rare medicines", icon: Sparkles },
        { href: "/cart", label: "Cart", icon: ShoppingCart, badge: c.cart },
        // Orders to pay.
        { href: "/patient/orders", label: "My orders", icon: Package, tab: "Orders", badge: d.orders.filter(needsPayment).length },
      ],
    },
  ],
  doctor: (d) => [
    { items: [{ href: "/doctor", label: "Dashboard", icon: LayoutDashboard, tab: "Home" }] },
    {
      title: "Consultations",
      items: [{ href: "/doctor/appointments", label: "Appointments", icon: CalendarCheck, tab: "Visits", badge: d.appointments.filter((a) => a.status === "requested").length }],
    },
    {
      title: "Prescriptions",
      items: [
        { href: "/doctor/prescriptions/new", label: "New prescription", icon: FilePlus, tab: "Prescribe" },
        { href: "/doctor/prescriptions", label: "Prescription history", icon: FileText, tab: "History" },
      ],
    },
    {
      title: "Medicines",
      items: [
        { href: "/doctor/medicines", label: "Medicine reviews", icon: ClipboardCheck, badge: d.me.status === "verified" ? d.pendingMedicines.length : 0 },
        { href: "/medicines", label: "Medicine catalogue", icon: Pill },
      ],
    },
  ],
  pharmacist: (d) => [
    { items: [{ href: "/pharmacist", label: "Dashboard", icon: LayoutDashboard, tab: "Home" }] },
    {
      title: "Store",
      items: [
        {
          href: "/pharmacist/orders", label: "Orders", icon: Package, tab: "Orders",
          badge: d.orders.filter((o) => !o.refillId && (o.status === "placed" || o.status === "pre-order")).length,
        },
        {
          href: "/pharmacist/refills", label: "Refill orders", icon: Repeat, tab: "Refills",
          // New refill orders plus auto-refill requests waiting for an answer.
          badge: d.orders.filter((o) => o.refillId && (o.status === "placed" || o.status === "pre-order")).length + d.refills.filter((r) => r.approval !== "accepted").length,
        },
        { href: "/pharmacist/inventory", label: "Inventory", icon: Warehouse, tab: "Stock" },
        { href: "/pharmacist/pharmacy", label: "My pharmacy", icon: Store },
      ],
    },
  ],
  admin: (d) => [
    { items: [{ href: "/admin", label: "Dashboard", icon: LayoutDashboard, tab: "Home" }] },
    {
      title: "Verifications",
      items: [
        { href: "/admin/doctors", label: "Doctors", icon: Stethoscope, tab: "Doctors", badge: pendingDoctors(d).length },
        { href: "/admin/pharmacies", label: "Pharmacies", icon: Store, badge: pendingPharmacies(d).length },
      ],
    },
    {
      title: "Patients",
      items: [
        { href: "/admin/prescriptions", label: "Uploaded prescriptions", icon: FileText, badge: pendingUploads(d).length },
        { href: "/admin/prescriptions/approved", label: "Approved prescriptions", icon: FileCheck },
        { href: "/admin/patients", label: "Patient accounts", icon: UserRound },
      ],
    },
    {
      title: "Catalogue",
      items: [
        { href: "/admin/medicines", label: "Medicine database", icon: Pill, tab: "Medicines", badge: d.medicines.filter((m) => m.review?.status === "pending").length },
        // Paid orders waiting for their next step.
        { href: "/admin/orders", label: "Orders", icon: Package, tab: "Orders", badge: d.orders.filter((o) => NEXT_STATUS[o.status] && isPaid(o)).length },
      ],
    },
  ],
};

/** Same for every role: the signed-in user's own profile and password page. */
const accountGroup = (role: Role): NavGroup => ({
  title: "Account",
  items: [{ href: `${ROLE_HOME[role]}/profile`, label: "My profile", icon: UserRound }],
});

/** The shell, fed with this role's menu. Lives inside the data provider so the menu can show counts. */
function RoleShell({ role, user, children }: { role: Role; user: Session; children: React.ReactNode }) {
  const data = useDashboardData();
  const { count } = useCart();
  return (
    <DashboardShell roleLabel={ROLE_LABEL[role]} home={ROLE_HOME[role]} user={user} nav={[...NAV[role](data, { cart: count }), accountGroup(role)]}>
      {children}
    </DashboardShell>
  );
}

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" role="status" aria-label="Loading" />
    </div>
  );
}

/**
 * Client-side guard + shell for a role dashboard.
 * Wrong role or no session: patient/doctor go to /login; /admin shows its own login form.
 */
export function RoleDashboard({ role, children }: { role: Role; children: React.ReactNode }) {
  const router = useRouter();
  const { user, ready } = useAuth();
  const allowed = ready && user?.role === role;
  // Non-admin routes bounce away; the admin route shows its login form in place.
  const redirectTo = !ready || allowed ? null : user ? ROLE_HOME[user.role] : role === "admin" ? null : "/login";

  useEffect(() => {
    if (redirectTo) router.replace(redirectTo);
  }, [redirectTo, router]);

  if (!ready) return <Splash />;
  if (allowed && user) {
    return (
      <DashboardDataProvider key={user.id}>
        <DecisionProvider>
          <RoleShell role={role} user={user}>{children}</RoleShell>
        </DecisionProvider>
      </DashboardDataProvider>
    );
  }
  if (role === "admin" && !user) return <AdminLogin />;
  return <Splash />;
}
