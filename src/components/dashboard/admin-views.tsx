"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck, Ban, ChevronDown, ChevronRight, FileCheck, FileText, Package, Pencil, Pill, Plus, ShieldCheck, Sparkles, Stethoscope, Store, Trash2, UserRound, Users, Wallet, X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RxBadge, StatusBadge } from "@/components/shared/status-badge";
import { MedicineImageField, type ImageChange } from "@/components/medicine/medicine-image-field";
import { MedicineThumb } from "@/components/medicine/medicine-thumb";
import { useDashboardData, type DashUser } from "@/components/dashboard/data-provider";
import { useDecision, type DecisionText } from "@/components/dashboard/decision-dialog";
import {
  confirmAction, EmptyState, FilterTabs, MeterList, NextStepButton, Notice, OrdersTable, panelClass, RecentOrders, RX_STATE, RxFileLink, SearchField, SectionHeader, selectClass, TableCard, useFeedback,
} from "@/components/dashboard/shared";
import { bannerButton, Welcome, WelcomeChip } from "@/components/dashboard/welcome";
import { CITIES, formatBDT } from "@/lib/constants";
import { isMedicineLive, prescriptionState } from "@/lib/rules";
import { cn } from "@/lib/utils";
import { approvedUploads, pendingDoctors, pendingPharmacies, pendingUploads, suspendedUploads } from "@/lib/verifications";
import type { Medicine, OrderStatus, Pharmacy, Prescription, VerificationStatus } from "@/lib/types";

const ORDER_STATUS_ORDER: OrderStatus[] = ["placed", "pre-order", "confirmed", "packed", "delivered", "cancelled"];

/**
 * Latest request first. Ids count up ("u-12", "ph9", "rx-1006"), so the highest number is the newest.
 * Sample accounts ("u-doc1") have no number: they come last.
 */
function newestFirst<T extends { id: string }>(records: T[]): T[] {
  const n = (r: T) => Number(/^[a-z]+-?([0-9]+)$/.exec(r.id)?.[1] ?? 0);
  return [...records].reverse().sort((a, b) => n(b) - n(a));
}

function Decision({ onDecide }: { onDecide: (s: VerificationStatus) => void }) {
  return (
    <div className="flex justify-end gap-2">
      <Button size="sm" onClick={() => onDecide("verified")}>Approve</Button>
      <Button size="sm" variant="destructive" onClick={() => onDecide("rejected")}>Reject</Button>
    </div>
  );
}

function SuspendToggle({ status, onDecide }: { status: VerificationStatus; onDecide: (s: VerificationStatus) => void }) {
  if (status === "verified") return <Button size="sm" variant="destructive" onClick={() => onDecide("suspended")}>Suspend</Button>;
  if (status === "suspended") return <Button size="sm" variant="outline" onClick={() => onDecide("verified")}>Reinstate</Button>;
  if (status === "rejected") return <Button size="sm" variant="outline" onClick={() => onDecide("verified")}>Approve</Button>;
  return null;
}

/** The buttons that fit the current status of an account or pharmacy. */
function StatusActions({ status, onDecide }: { status: VerificationStatus; onDecide: (s: VerificationStatus) => void }) {
  if (status === "pending") return <Decision onDecide={onDecide} />;
  return <div className="flex justify-end"><SuspendToggle status={status} onDecide={onDecide} /></div>;
}

export function AdminOverview() {
  const d = useDashboardData();
  const doctorsToVerify = pendingDoctors(d).length;
  const pharmaciesToVerify = pendingPharmacies(d).length;
  const uploadsToReview = pendingUploads(d).length;
  const pending = doctorsToVerify + pharmaciesToVerify + uploadsToReview;
  const live = d.orders.filter((o) => o.status !== "cancelled");
  const liveMedicines = d.medicines.filter(isMedicineLive);
  const awaiting = d.medicines.filter((m) => m.review?.status === "pending");

  const queue = [
    { label: "Doctors", hint: "BMDC registration check", count: doctorsToVerify, icon: Stethoscope, href: "/admin/doctors" },
    { label: "Pharmacies", hint: "Licence and pharmacist check", count: pharmaciesToVerify, icon: Store, href: "/admin/pharmacies" },
    { label: "Uploaded prescriptions", hint: "Compare the file with the medicines", count: uploadsToReview, icon: FileText, href: "/admin/prescriptions" },
    { label: "Medicines awaiting a doctor", hint: "Live after a verified doctor approves", count: awaiting.length, icon: Pill, href: "/admin/medicines" },
  ];
  // The first list with something waiting.
  const nextReview = queue.find((q) => q.count > 0)?.href ?? "/admin/doctors";
  const byStatus = ORDER_STATUS_ORDER.map((s) => ({ status: s, n: d.orders.filter((o) => o.status === s).length })).filter((r) => r.n > 0);

  return (
    <div className="space-y-6">
      <Welcome
        blurb="Verify doctors and pharmacies, manage the medicine database and keep orders in check."
        meta={
          <>
            <WelcomeChip><BadgeCheck className="size-3.5" /> {pending + awaiting.length === 0 ? "Review queue is clear" : `${pending + awaiting.length} waiting for review`}</WelcomeChip>
            <WelcomeChip><Sparkles className="size-3.5" /> {d.interactionCount} caution rules</WelcomeChip>
          </>
        }
        actions={
          <>
            <Link href={nextReview} className={bannerButton.solid}><ShieldCheck /> Review queue</Link>
            <Link href="/admin/medicines" className={bannerButton.ghost}><Pill /> Medicine database</Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Pending verifications" value={pending} icon={BadgeCheck} tone="amber" href={nextReview} hint={pending ? "Waiting for you" : "All reviewed"} />
        <StatCard label="Live medicines" value={liveMedicines.length} icon={Pill} href="/admin/medicines" hint={awaiting.length ? `${awaiting.length} awaiting doctor review` : `${liveMedicines.filter((m) => m.rare).length} rare`} />
        <StatCard label="Orders" value={d.orders.length} icon={Package} tone="sky" href="/admin/orders" hint={`${d.orders.length - live.length} cancelled`} />
        <StatCard label="Order value" value={formatBDT(live.reduce((s, o) => s + o.total, 0))} icon={Wallet} tone="emerald" hint="excludes cancelled" />
        <StatCard label="Verified pharmacies" value={d.pharmacies.filter((p) => p.status === "verified").length} icon={Store} tone="violet" href="/admin/pharmacies" hint={`${d.pharmacies.length} registered`} />
        <StatCard label="Verified doctors" value={d.users.filter((u) => u.role === "doctor" && u.status === "verified").length} icon={Stethoscope} tone="sky" href="/admin/doctors" hint={`${d.users.filter((u) => u.role === "doctor").length} registered`} />
        <StatCard label="Patients" value={d.users.filter((u) => u.role === "patient").length} icon={Users} tone="rose" href="/admin/patients" />
        <StatCard label="Caution rules" value={`${d.interactionCount} pairs`} icon={Sparkles} hint="interaction table" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0">
          <SectionHeader title="Latest orders" icon={Package} href="/admin/orders" linkLabel="All orders" />
          <RecentOrders orders={d.orders.slice(0, 6)} show={{ patient: true, pharmacy: true }} />
        </section>

        <div className="min-w-0 space-y-6">
          <section>
            <SectionHeader title="Needs attention" icon={BadgeCheck} count={pending + awaiting.length} />
            <ul className={cn(panelClass, "divide-y")}>
              {queue.map((q) => (
                <li key={q.label}>
                  <Link href={q.href} className="flex items-center gap-3 px-4 py-3 transition hover:bg-muted/50">
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", q.count ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-muted text-muted-foreground")}>
                      <q.icon className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{q.label}</span>
                      <span className="block truncate text-xs text-muted-foreground">{q.count ? q.hint : "Nothing waiting"}</span>
                    </span>
                    <span className={cn("text-lg font-semibold tabular-nums", !q.count && "text-muted-foreground")}>{q.count}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <SectionHeader title="Orders by status" icon={Package} />
            {byStatus.length === 0 ? (
              <EmptyState icon={Package}>No orders yet.</EmptyState>
            ) : (
              <div className={cn(panelClass, "p-4")}>
                <MeterList
                  label="Share of all orders in each status"
                  rows={byStatus.map(({ status, n }) => ({
                    key: status,
                    label: <span className="capitalize">{status}</span>,
                    value: n,
                    max: d.orders.length,
                    figure: `${n} · ${Math.round((n / d.orders.length) * 100)}%`,
                  }))}
                />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

type RxDecision = "approve" | "reject" | "suspend" | "reinstate";

/** Per button: what the server is told, what the pop-up says, and the reason to ask for (the patient sees it). */
const RX_DECISION: Record<RxDecision, { send: "approve" | "reject" | "suspend"; loading: string; success: string; ask?: string }> = {
  approve: { send: "approve", loading: "Approving", success: "approved" },
  reject: { send: "reject", loading: "Rejecting", success: "rejected", ask: "Reason for the patient (for example: unreadable photo, no doctor signature):" },
  suspend: { send: "suspend", loading: "Suspending", success: "suspended", ask: "Reason for the patient (for example: the doctor withdrew it, approved by mistake):" },
  reinstate: { send: "approve", loading: "Reinstating", success: "approved again" },
};

/** Sends a decision on an uploaded prescription and reports the result in the pop-up. */
function useRxReview() {
  const { run } = useDashboardData();
  const report = useDecision();
  return (id: string, decision: RxDecision) => {
    const { send, loading, success, ask } = RX_DECISION[decision];
    let note = "";
    if (ask) {
      note = window.prompt(ask)?.trim() ?? "";
      if (!note) return;
    }
    void report(run("POST", `/api/prescriptions/${id}/review`, { decision: send, note }), { loading: `${loading} ${id}…`, success: `${id} ${success}.` });
  };
}

/** The cells every prescription table of the admin starts with: id, patient, medicines and file. */
function RxCells({ rx }: { rx: Prescription }) {
  const d = useDashboardData();
  return (
    <>
      <TableCell data-primary className="font-medium">{rx.id}<div className="text-xs font-normal text-muted-foreground">{rx.doctorName || "Doctor not given"} · {rx.issuedAt}</div></TableCell>
      <TableCell data-label="Patient">{d.users.find((u) => u.id === rx.patientId)?.name ?? "Unknown patient"}</TableCell>
      <TableCell data-label="Medicines" className="text-xs">
        <div className="space-y-1.5 md:max-w-60 md:whitespace-normal">
          {rx.items.map((i) => {
            const m = d.medicines.find((x) => x.id === i.medicineId);
            return (
              <div key={i.medicineId} className="flex items-center gap-2 max-md:justify-end">
                <MedicineThumb medicine={m} className="size-7 rounded-md" px={28} />
                <span>{m ? `${m.brand} ${m.strength}` : "Removed medicine"}{m?.rx ? " (Rx)" : ""} · {i.dose}</span>
              </div>
            );
          })}
        </div>
      </TableCell>
      <TableCell data-label="File" className="text-xs">
        {/* A long file name must not push the buttons out of the table. */}
        <div className="max-w-32 max-md:ml-auto max-md:max-w-48">{rx.fileType ? <RxFileLink rx={rx} /> : <span className="text-muted-foreground">No file stored</span>}</div>
      </TableCell>
    </>
  );
}

/** Patient-uploaded prescriptions. They unlock Rx medicines only after an admin compares the file with the listed medicines. */
export function AdminPrescriptions() {
  const d = useDashboardData();
  const decide = useRxReview();
  const pending = newestFirst(pendingUploads(d));

  return (
    <>
      <PageHeader title="Uploaded prescriptions" description="Compare the file with the medicines listed. Rx-only medicines unlock for the patient once you approve." />
      <div className="space-y-4">
        {pending.length === 0 ? (
          <EmptyState icon={FileText}>No uploaded prescription is waiting for review.</EmptyState>
        ) : (
          <TableCard>
              <Table className="table-stack">
                <TableHeader>
                  <TableRow><TableHead>Prescription</TableHead><TableHead>Patient</TableHead><TableHead>Medicines listed</TableHead><TableHead>File</TableHead><TableHead className="text-right">Action</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {pending.map((rx) => (
                    <TableRow key={rx.id}>
                      <RxCells rx={rx} />
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button size="sm" disabled={!rx.fileType} onClick={() => decide(rx.id, "approve")}>Approve</Button>
                          <Button size="sm" variant="destructive" onClick={() => decide(rx.id, "reject")}>Reject</Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          </TableCard>
        )}
      </div>
    </>
  );
}

/** Uploaded prescriptions the admin approved. Suspending one locks its Rx medicines again until it is reinstated. */
export function AdminApprovedPrescriptions() {
  const d = useDashboardData();
  const decide = useRxReview();
  const [tab, setTab] = useState<"approved" | "suspended">("approved");
  const approved = newestFirst(approvedUploads(d));
  const suspended = newestFirst(suspendedUploads(d));
  const rows = tab === "approved" ? approved : suspended;

  return (
    <>
      <PageHeader title="Approved prescriptions" description="Every uploaded prescription you approved. Suspend one to stop the patient buying its Rx-only medicines." />
      <div className="space-y-4">
        <FilterTabs
          label="Prescriptions to show"
          value={tab}
          onChange={setTab}
          items={[{ key: "approved", label: "Approved", count: approved.length }, { key: "suspended", label: "Suspended", count: suspended.length }]}
        />
        {rows.length === 0 ? (
          <EmptyState icon={tab === "approved" ? FileCheck : Ban}>{tab === "approved" ? "No uploaded prescription is approved yet." : "No prescription is suspended."}</EmptyState>
        ) : (
          <TableCard>
            <Table className="table-stack">
              <TableHeader>
                <TableRow><TableHead>Prescription</TableHead><TableHead>Patient</TableHead><TableHead>Medicines listed</TableHead><TableHead>File</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((rx) => {
                  const state = RX_STATE[prescriptionState(rx)];
                  return (
                    <TableRow key={rx.id}>
                      <RxCells rx={rx} />
                      <TableCell data-label="Status">
                        <div className="whitespace-normal max-md:text-right md:w-36">
                          <Badge variant={state.variant}>{state.label}</Badge>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {tab === "approved" ? `Approved ${rx.review?.reviewedAt ?? "-"} · until ${rx.validUntil}` : `Since ${rx.review?.reviewedAt ?? "-"} · ${rx.review?.note ?? "No reason given"}`}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end">
                          {tab === "approved"
                            ? <Button size="sm" variant="destructive" onClick={() => decide(rx.id, "suspend")}>Suspend</Button>
                            : <Button size="sm" variant="outline" onClick={() => decide(rx.id, "reinstate")}>Reinstate</Button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableCard>
        )}
      </div>
    </>
  );
}

/** What the pop-up says while an account or pharmacy changes status, and after. */
function statusText(name: string, from: VerificationStatus, to: VerificationStatus): DecisionText {
  const verb = to === "rejected" ? "Rejecting" : to === "suspended" ? "Suspending" : from === "suspended" ? "Reinstating" : "Approving";
  return { loading: `${verb} ${name}…`, success: `${name} is now ${to}.` };
}

/** Changes an account or pharmacy status and reports the result in the pop-up. */
function useStatusChange() {
  const { run } = useDashboardData();
  const report = useDecision();
  return {
    setUser: (u: DashUser, status: VerificationStatus) => report(run("PATCH", `/api/users/${u.id}`, { status }), statusText(u.name, u.status, status)),
    setPharmacy: (p: Pharmacy, status: VerificationStatus) => report(run("PATCH", `/api/pharmacies/${p.id}`, { status }), statusText(p.name, p.status, status)),
  };
}

/** Doctor verification: the ones waiting for a decision first, every doctor behind the second tab. */
export function AdminDoctors() {
  const d = useDashboardData();
  const { setUser } = useStatusChange();
  const [tab, setTab] = useState<"pending" | "all">("pending");
  const all = newestFirst(d.users.filter((u) => u.role === "doctor"));
  const pending = newestFirst(pendingDoctors(d));
  const rows = tab === "pending" ? pending : all;

  return (
    <>
      <PageHeader title="Doctors" description="Check the BMDC registration before you approve. Only approved doctors can take appointments and issue prescriptions." />
      <div className="space-y-4">
        <FilterTabs
          label="Doctors to show"
          value={tab}
          onChange={setTab}
          items={[{ key: "pending", label: "To verify", count: pending.length }, { key: "all", label: "All doctors", count: all.length }]}
        />
        {rows.length === 0 ? (
          <EmptyState icon={BadgeCheck}>{tab === "pending" ? "No doctor is waiting for verification." : "No doctor has registered yet."}</EmptyState>
        ) : (
          <TableCard>
            <Table className="table-stack">
              <TableHeader>
                <TableRow><TableHead>Doctor</TableHead><TableHead>BMDC no.</TableHead><TableHead>City</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell data-primary className="font-medium">{u.name}<div className="text-xs font-normal text-muted-foreground">{u.identifier}</div></TableCell>
                    <TableCell data-label="BMDC no.">{u.registrationNo ?? "-"}</TableCell>
                    <TableCell data-label="City">{u.city}</TableCell>
                    <TableCell data-label="Status"><StatusBadge status={u.status} /></TableCell>
                    <TableCell><StatusActions status={u.status} onDecide={(s) => setUser(u, s)} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        )}
      </div>
    </>
  );
}

export function AdminPatients() {
  const d = useDashboardData();
  const { setUser } = useStatusChange();
  const patients = newestFirst(d.users.filter((u) => u.role === "patient"));

  return (
    <>
      <PageHeader title="Patient accounts" description="Patients need no approval. Suspend an account to block its login." />
      <div className="space-y-4">
        {patients.length === 0 ? (
          <EmptyState icon={UserRound}>No patient has registered yet.</EmptyState>
        ) : (
          <TableCard>
            <Table className="table-stack">
              <TableHeader>
                <TableRow><TableHead>Name</TableHead><TableHead>City</TableHead><TableHead>Orders</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {patients.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell data-primary className="font-medium">{u.name}<div className="text-xs font-normal text-muted-foreground">{u.identifier}</div></TableCell>
                    <TableCell data-label="City">{u.city}</TableCell>
                    <TableCell data-label="Orders" className="tabular-nums">{d.orders.filter((o) => o.patientId === u.id).length}</TableCell>
                    <TableCell data-label="Status"><StatusBadge status={u.status} /></TableCell>
                    <TableCell><StatusActions status={u.status} onDecide={(s) => setUser(u, s)} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        )}
      </div>
    </>
  );
}

function PharmacyEditForm({ pharmacy, onDone }: { pharmacy: Pharmacy; onDone: () => void }) {
  const { run } = useDashboardData();
  const [form, setForm] = useState({ name: pharmacy.name, city: pharmacy.city, area: pharmacy.area, address: pharmacy.address, phone: pharmacy.phone, licenseNo: pharmacy.licenseNo });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const r = await run("PATCH", `/api/pharmacies/${pharmacy.id}`, form);
    if (r.ok) onDone();
    else setError(r.error);
  }

  return (
    <form onSubmit={save} className="grid gap-3 sm:grid-cols-3" noValidate>
      <div className="space-y-1.5"><Label>Name</Label><Input className="h-9" value={form.name} onChange={(e) => set("name", e.target.value)} /></div>
      <div className="space-y-1.5"><Label>City</Label><select className={selectClass} value={form.city} onChange={(e) => set("city", e.target.value)}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></div>
      <div className="space-y-1.5"><Label>Area</Label><Input className="h-9" value={form.area} onChange={(e) => set("area", e.target.value)} /></div>
      <div className="space-y-1.5 sm:col-span-2"><Label>Address</Label><Input className="h-9" value={form.address} onChange={(e) => set("address", e.target.value)} /></div>
      <div className="space-y-1.5"><Label>Phone</Label><Input className="h-9" value={form.phone} onChange={(e) => set("phone", e.target.value)} /></div>
      <div className="space-y-1.5"><Label>Licence no.</Label><Input className="h-9" value={form.licenseNo} onChange={(e) => set("licenseNo", e.target.value)} /></div>
      <div className="flex items-end gap-2 sm:col-span-2">
        <Button type="submit" size="sm">Save</Button>
        <Button type="button" size="sm" variant="outline" onClick={onDone}>Cancel</Button>
        {error && <span className="text-sm text-destructive">{error}</span>}
      </div>
    </form>
  );
}

export function AdminPharmacies() {
  const d = useDashboardData();
  const { setUser, setPharmacy } = useStatusChange();
  const { done, node } = useFeedback();
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  // Waiting for a decision first, then newest first.
  const waiting = new Set(pendingPharmacies(d).map((p) => p.id));
  const rows = newestFirst(d.pharmacies).sort((a, b) => Number(waiting.has(b.id)) - Number(waiting.has(a.id)));

  return (
    <>
      <PageHeader title="Pharmacies" description="Check the licence and the pharmacist before you approve. Only approved pharmacies can sell; suspended ones cannot receive orders." />
      <div className="space-y-4">
        {node}
        <TableCard>
            {/* Cells wrap instead of scrolling sideways, so the buttons are never cut off. */}
            <Table className="table-stack [&_td]:whitespace-normal">
              <TableHeader>
                <TableRow><TableHead><span className="sr-only">Details</span></TableHead><TableHead>Pharmacy</TableHead><TableHead>Pharmacist</TableHead><TableHead>Listings</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => {
                  const pharmacists = d.users.filter((u) => u.pharmacyId === p.id);
                  const waitingPharmacist = pharmacists.find((u) => u.status === "pending");
                  const listings = d.stock.filter((s) => s.pharmacyId === p.id);
                  const isOpen = open === p.id;
                  const toggle = () => setOpen(isOpen ? null : p.id);
                  return (
                    <Fragment key={p.id}>
                      <TableRow>
                        <TableCell data-desktop-only className="w-8">
                          <Button size="icon-sm" variant="ghost" aria-expanded={isOpen} aria-label={`${isOpen ? "Hide" : "Show"} details of ${p.name}`} onClick={toggle}>
                            {isOpen ? <ChevronDown /> : <ChevronRight />}
                          </Button>
                        </TableCell>
                        <TableCell data-primary className="font-medium">{p.name}<div className="text-xs font-normal text-muted-foreground">{p.licenseNo} · {p.city}</div></TableCell>
                        <TableCell data-label="Pharmacist">
                          {pharmacists.length === 0 ? "-" : (
                            <div className="space-y-2">
                              {pharmacists.map((u) => (
                                <div key={u.id}>
                                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 max-md:justify-end">{u.name} {u.status !== "verified" && <StatusBadge status={u.status} />}</span>
                                  <span className="block text-xs text-muted-foreground">{u.registrationNo ?? "No registration no."}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell data-label="Listings" className="tabular-nums">{listings.length}</TableCell>
                        <TableCell data-label="Status"><StatusBadge status={p.status} /></TableCell>
                        <TableCell>
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button size="sm" variant="ghost" className="mr-auto md:hidden" aria-expanded={isOpen} onClick={toggle}>
                              {isOpen ? <ChevronDown /> : <ChevronRight />} {isOpen ? "Hide details" : "Details"}
                            </Button>
                            {p.status === "pending" ? (
                              <Decision onDecide={(s) => setPharmacy(p, s)} />
                            ) : (
                              <>
                                {p.status === "verified" && waitingPharmacist && <Button size="sm" onClick={() => setUser(waitingPharmacist, "verified")}>Approve pharmacist</Button>}
                                <SuspendToggle status={p.status} onDecide={(s) => setPharmacy(p, s)} />
                              </>
                            )}
                            <Button size="icon-sm" variant="outline" aria-label={`Edit ${p.name}`} title="Edit" onClick={() => { setOpen(p.id); setEditing(p.id); }}><Pencil /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                      {isOpen && (
                        <TableRow className="bg-muted/30 hover:bg-muted/30">
                          <TableCell colSpan={6} className="whitespace-normal md:pl-12">
                            <div className="space-y-4 py-2">
                              {editing === p.id ? (
                                <PharmacyEditForm pharmacy={p} onDone={() => setEditing(null)} />
                              ) : (
                                <p className="text-sm text-muted-foreground">{p.address} · {p.phone || "no phone"}</p>
                              )}
                              {pharmacists.length > 0 && (
                                <div>
                                  <p className="mb-2 text-sm font-semibold">Pharmacist</p>
                                  <ul className="space-y-2">
                                    {pharmacists.map((u) => (
                                      <li key={u.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                                        <span>{u.name} <span className="text-muted-foreground">· {u.registrationNo ?? "no registration no."} · {u.identifier}</span></span>
                                        <StatusBadge status={u.status} />
                                        <StatusActions status={u.status} onDecide={(s) => setUser(u, s)} />
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}
                              <div>
                                <p className="mb-2 text-sm font-semibold">Listings ({listings.length})</p>
                                {listings.length === 0 ? (
                                  <p className="text-sm text-muted-foreground">No medicines listed.</p>
                                ) : (
                                  <ul className="flex flex-wrap gap-2">
                                    {listings.map((s) => {
                                      const m = d.medicines.find((x) => x.id === s.medicineId);
                                      return (
                                        <li key={s.medicineId} className="flex items-center gap-1.5 rounded-full border bg-background py-1 pl-1 pr-1 text-sm">
                                          <MedicineThumb medicine={m} className="size-6 rounded-full" px={24} />
                                          {m?.brand ?? "Removed"} · {s.quantity} · {formatBDT(s.price)}
                                          <Button
                                            size="icon-xs" variant="ghost" aria-label={`Remove ${m?.brand} listing`}
                                            onClick={() => confirmAction(`Remove the ${m?.brand} listing from ${p.name}?`) && done(d.run("DELETE", `/api/stock/${s.medicineId}?pharmacyId=${p.id}`), "Listing removed.")}
                                          ><X /></Button>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                )}
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
        </TableCard>
      </div>
    </>
  );
}

function MedicineForm({ medicine, onDone, onCancel }: { medicine?: Medicine; onDone: (label: string) => void; onCancel?: () => void }) {
  const { run } = useDashboardData();
  const [image, setImage] = useState<ImageChange>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    const r = await run(medicine ? "PATCH" : "POST", medicine ? `/api/medicines/${medicine.id}` : "/api/medicines", {
      brand: text("brand"), generic: text("generic"), strength: text("strength"), form: text("form"),
      manufacturer: text("manufacturer"), category: text("category"), price: Number(f.get("price")),
      ingredients: text("ingredients"), rx: f.get("rx") === "on", rare: f.get("rare") === "on",
      imageData: image,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setError(null);
    form.reset();
    setImage(undefined);
    onDone(`${text("brand")} ${text("strength")}`);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <MedicineImageField medicine={medicine} value={image} onChange={setImage} />
      <div className="grid gap-3 sm:grid-cols-2 [&_[data-slot=input]]:h-10">
        <div className="space-y-1.5"><Label htmlFor="brand">Brand</Label><Input id="brand" name="brand" defaultValue={medicine?.brand} required /></div>
        <div className="space-y-1.5"><Label htmlFor="generic">Generic</Label><Input id="generic" name="generic" defaultValue={medicine?.generic} required /></div>
        <div className="space-y-1.5"><Label htmlFor="strength">Strength</Label><Input id="strength" name="strength" placeholder="500 mg" defaultValue={medicine?.strength} required /></div>
        <div className="space-y-1.5">
          <Label htmlFor="form">Form</Label>
          <select id="form" name="form" className={selectClass} defaultValue={medicine?.form}>{["Tablet", "Capsule", "Syrup", "Injection"].map((f) => <option key={f}>{f}</option>)}</select>
        </div>
        <div className="space-y-1.5"><Label htmlFor="manufacturer">Manufacturer</Label><Input id="manufacturer" name="manufacturer" defaultValue={medicine?.manufacturer} required /></div>
        <div className="space-y-1.5"><Label htmlFor="category">Category</Label><Input id="category" name="category" defaultValue={medicine?.category} required /></div>
        <div className="space-y-1.5"><Label htmlFor="price">Price (৳)</Label><Input id="price" name="price" type="number" min={0} defaultValue={medicine?.price} required /></div>
        <div className="space-y-1.5"><Label htmlFor="ingredients">Ingredients</Label><Input id="ingredients" name="ingredients" placeholder="comma or new line" defaultValue={medicine?.ingredients.join(", ")} /></div>
      </div>
      <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        A verified doctor adds the description, uses, cautions, side effects and interactions. The medicine goes live only after a doctor approves it.
        {medicine && isMedicineLive(medicine) && " Changing generic, ingredients, strength, form or Rx sends it back for review and takes it off sale until approved."}
        {medicine?.review?.status === "rejected" && " Saving sends it for review again."}
      </p>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-1.5"><input type="checkbox" name="rx" defaultChecked={medicine?.rx} /> Rx only</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" name="rare" defaultChecked={medicine?.rare} /> Rare</label>
      </div>
      {error && <Notice kind="err">{error}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" className="h-10 flex-1" disabled={busy}>{busy ? "Saving…" : medicine ? "Save changes" : "Add and send for review"}</Button>
        {onCancel && <Button type="button" variant="outline" className="h-10 px-4" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

/** Shows whether a medicine is live, waiting for a doctor, or rejected (with the reason). */
function ReviewBadge({ medicine, reviewer }: { medicine: Medicine; reviewer?: string }) {
  const r = medicine.review;
  if (!r || r.status === "approved") {
    return (
      <div>
        <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" variant="secondary">Live</Badge>
        {reviewer && <p className="mt-1 text-xs text-muted-foreground">{reviewer}, {r?.reviewedAt}</p>}
      </div>
    );
  }
  if (r.status === "pending") {
    return (
      <div>
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" variant="secondary">Awaiting doctor</Badge>
        {r.note && <p className="mt-1 text-xs text-muted-foreground">{r.note}</p>}
      </div>
    );
  }
  return (
    <div>
      <Badge className="bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" variant="secondary">Rejected</Badge>
      <p className="mt-1 text-xs text-muted-foreground">{reviewer ? `${reviewer}: ` : ""}{r.note}</p>
    </div>
  );
}

export function AdminMedicines() {
  const d = useDashboardData();
  const { done, show, node } = useFeedback();
  // `editing` stays set while the panel slides out, so its title does not flip to "Add medicine".
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = newestFirst(d.medicines.filter((m) => !q || `${m.brand} ${m.generic} ${m.category}`.toLowerCase().includes(q)));

  async function remove(m: Medicine) {
    const listings = d.stock.filter((s) => s.medicineId === m.id).length;
    if (!confirmAction(`Delete ${m.brand} ${m.strength}? It will also be removed from ${listings} pharmacy listing${listings === 1 ? "" : "s"}.`)) return;
    await done(d.run("DELETE", `/api/medicines/${m.id}`), `${m.brand} deleted.`);
  }

  /** Opens the side panel: with a medicine to edit it, without one to add a new one. */
  function openForm(m: Medicine | null) {
    setEditing(m);
    setOpen(true);
  }

  return (
    <>
      <PageHeader
        title="Medicine database"
        description="Add a medicine with its basic details. It goes live after a verified doctor reviews it and supplies the cautions the AI layer uses."
        actions={<Button className="h-10 px-4" onClick={() => openForm(null)}><Plus /> Add medicine</Button>}
      />
      <div className="space-y-3">
        {node}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SearchField value={query} onChange={setQuery} placeholder="Search medicines…" label="Search medicines" />
          <p className="text-xs text-muted-foreground">{shown.length} of {d.medicines.length} medicines</p>
        </div>
        {shown.length === 0 ? (
          <EmptyState icon={Pill}>No medicine matches “{query}”.</EmptyState>
        ) : (
          <TableCard>
            {/* Cells wrap instead of scrolling sideways, so no column is ever cut off. */}
            <Table className="table-stack [&_td]:whitespace-normal">
              <TableHeader>
                <TableRow><TableHead>Medicine</TableHead><TableHead>Category</TableHead><TableHead>Type</TableHead><TableHead>Price</TableHead><TableHead>Doctor review</TableHead><TableHead className="text-right">Actions</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((m) => (
                  <TableRow key={m.id} className={open && editing?.id === m.id ? "bg-muted/50" : undefined}>
                    <TableCell data-primary>
                      <span className="flex items-center gap-3 text-left">
                        <MedicineThumb medicine={m} className="size-10" />
                        <span className="min-w-0">
                          <span className="block font-medium min-[1100px]:whitespace-nowrap">{m.brand} {m.strength}</span>
                          <span className="block text-xs text-muted-foreground">{m.generic}</span>
                        </span>
                      </span>
                    </TableCell>
                    <TableCell data-label="Category">{m.category}</TableCell>
                    <TableCell data-label="Type"><span className="inline-flex flex-wrap justify-end gap-1 md:justify-start"><RxBadge rx={m.rx} />{m.rare && <Badge variant="outline">Rare</Badge>}</span></TableCell>
                    <TableCell data-label="Price" className="tabular-nums">{formatBDT(m.price)}</TableCell>
                    <TableCell data-label="Doctor review"><ReviewBadge medicine={m} reviewer={d.users.find((u) => u.id === m.review?.reviewedBy)?.name} /></TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="outline" onClick={() => openForm(m)} aria-label={`Edit ${m.brand} ${m.strength}`}><Pencil /> Edit</Button>
                        <Button size="sm" variant="destructive" onClick={() => remove(m)} aria-label={`Delete ${m.brand} ${m.strength}`}><Trash2 /></Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        )}
      </div>

      {/* A click outside does not close the panel: it would throw away what was typed. */}
      <Sheet open={open} onOpenChange={setOpen} disablePointerDismissal>
        <SheetContent className="dashboard-ui">
          <SheetHeader>
            <SheetTitle className="flex min-w-0 items-center gap-3">
              {editing && <MedicineThumb medicine={editing} className="size-10" />}
              {editing ? `Edit ${editing.brand}` : "Add medicine"}
            </SheetTitle>
          </SheetHeader>
          <SheetBody>
            <MedicineForm
              medicine={editing ?? undefined}
              onCancel={() => setOpen(false)}
              onDone={(label) => { show("ok", `${label} ${editing ? "updated" : "added"}.`); setOpen(false); }}
            />
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}

export function AdminOrders() {
  const d = useDashboardData();
  const report = useDecision();
  return (
    <>
      <PageHeader title="Orders" description="All orders across pharmacies. Once the patient has paid, move the order forward step by step, or cancel it." />
      <OrdersTable
        orders={d.orders}
        show={{ patient: true, pharmacy: true }}
        actions={(o) =>
          ["delivered", "cancelled"].includes(o.status) ? null : (
            <>
              <NextStepButton order={o} />
              <Button size="sm" variant="destructive" onClick={() => confirmAction(`Cancel order ${o.id}?`) && report(d.run("PATCH", `/api/orders/${o.id}`, { status: "cancelled" }), { loading: `Cancelling ${o.id}…`, success: `${o.id} cancelled.` })}>Cancel</Button>
            </>
          )
        }
      />
    </>
  );
}
