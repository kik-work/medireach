"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import {
  BadgeCheck, ChevronDown, ChevronRight, FileText, Package, Pencil, Pill, Plus, ShieldCheck, Sparkles, Stethoscope, Store, Trash2, UserRound, Users, Wallet, X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RxBadge, StatusBadge } from "@/components/shared/status-badge";
import { MedicineThumb } from "@/components/medicine/medicine-thumb";
import { useDashboardData } from "@/components/dashboard/data-provider";
import {
  confirmAction, EmptyState, MeterList, Notice, OrdersTable, panelClass, RecentOrders, RxFileLink, SearchField, SectionHeader, selectClass, TableCard, useFeedback,
} from "@/components/dashboard/shared";
import { bannerButton, Welcome, WelcomeChip } from "@/components/dashboard/welcome";
import { CITIES, formatBDT } from "@/lib/constants";
import { isMedicineLive } from "@/lib/rules";
import { cn } from "@/lib/utils";
import type { Medicine, OrderStatus, Pharmacy, VerificationStatus } from "@/lib/types";

const ORDER_STATUS_ORDER: OrderStatus[] = ["placed", "pre-order", "confirmed", "packed", "delivered", "cancelled"];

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

export function AdminOverview() {
  const d = useDashboardData();
  const pendingPeople = d.users.filter((u) => u.role !== "patient" && u.status === "pending").length;
  const pendingPharmacies = d.pharmacies.filter((p) => p.status === "pending").length;
  const pendingRx = d.prescriptions.filter((r) => r.uploaded && r.review?.status === "pending").length;
  const pending = pendingPeople + pendingPharmacies + pendingRx;
  const live = d.orders.filter((o) => o.status !== "cancelled");
  const liveMedicines = d.medicines.filter(isMedicineLive);
  const awaiting = d.medicines.filter((m) => m.review?.status === "pending");

  const queue = [
    { label: "Doctors & pharmacists", hint: "Registration check", count: pendingPeople, icon: Stethoscope, href: "/admin/verifications" },
    { label: "Pharmacy licences", hint: "Licence check", count: pendingPharmacies, icon: Store, href: "/admin/verifications" },
    { label: "Uploaded prescriptions", hint: "Compare the file with the medicines", count: pendingRx, icon: FileText, href: "/admin/verifications" },
    { label: "Medicines awaiting a doctor", hint: "Live after a verified doctor approves", count: awaiting.length, icon: Pill, href: "/admin/medicines" },
  ];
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
            <Link href="/admin/verifications" className={bannerButton.solid}><ShieldCheck /> Review queue</Link>
            <Link href="/admin/medicines" className={bannerButton.ghost}><Pill /> Medicine database</Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Pending verifications" value={pending} icon={BadgeCheck} tone="amber" href="/admin/verifications" hint={pending ? "Waiting for you" : "All reviewed"} />
        <StatCard label="Live medicines" value={liveMedicines.length} icon={Pill} href="/admin/medicines" hint={awaiting.length ? `${awaiting.length} awaiting doctor review` : `${liveMedicines.filter((m) => m.rare).length} rare`} />
        <StatCard label="Orders" value={d.orders.length} icon={Package} tone="sky" href="/admin/orders" hint={`${d.orders.length - live.length} cancelled`} />
        <StatCard label="Order value" value={formatBDT(live.reduce((s, o) => s + o.total, 0))} icon={Wallet} tone="emerald" hint="excludes cancelled" />
        <StatCard label="Verified pharmacies" value={d.pharmacies.filter((p) => p.status === "verified").length} icon={Store} tone="violet" href="/admin/pharmacies" hint={`${d.pharmacies.length} registered`} />
        <StatCard label="Verified doctors" value={d.users.filter((u) => u.role === "doctor" && u.status === "verified").length} icon={Stethoscope} tone="sky" hint={`${d.users.filter((u) => u.role === "doctor").length} registered`} />
        <StatCard label="Patients" value={d.users.filter((u) => u.role === "patient").length} icon={Users} tone="rose" />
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

/** Patient-uploaded prescriptions. They unlock Rx medicines only after an admin compares the file with the listed medicines. */
function UploadedPrescriptions() {
  const d = useDashboardData();
  const { done, node } = useFeedback();
  const pending = d.prescriptions.filter((r) => r.uploaded && r.review?.status === "pending");
  const name = (id: string) => d.users.find((u) => u.id === id)?.name ?? "Unknown patient";
  const medicine = (id: string) => d.medicines.find((m) => m.id === id);

  function decide(id: string, decision: "approve" | "reject") {
    let note = "";
    if (decision === "reject") {
      note = window.prompt("Reason for the patient (for example: unreadable photo, no doctor signature):")?.trim() ?? "";
      if (!note) return;
    }
    void done(d.run("POST", `/api/prescriptions/${id}/review`, { decision, note }), `${id} ${decision === "approve" ? "approved" : "rejected"}.`);
  }

  return (
    <section>
      <SectionHeader title="Uploaded prescriptions" icon={FileText} count={pending.length} />
      <div className="space-y-3">
        {node}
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
                      <TableCell data-primary className="font-medium">{rx.id}<div className="text-xs font-normal text-muted-foreground">{rx.doctorName || "Doctor not given"} · {rx.issuedAt}</div></TableCell>
                      <TableCell data-label="Patient">{name(rx.patientId)}</TableCell>
                      <TableCell data-label="Medicines" className="text-xs">
                        <div className="space-y-1.5">
                          {rx.items.map((i) => {
                            const m = medicine(i.medicineId);
                            return (
                              <div key={i.medicineId} className="flex items-center gap-2 max-md:justify-end">
                                <MedicineThumb medicine={m} className="size-7 rounded-md" px={28} />
                                <span>{m ? `${m.brand} ${m.strength}` : "Removed medicine"}{m?.rx ? " (Rx)" : ""} · {i.dose}</span>
                              </div>
                            );
                          })}
                        </div>
                      </TableCell>
                      <TableCell data-label="File" className="text-xs">{rx.fileType ? <RxFileLink rx={rx} /> : <span className="text-muted-foreground">No file stored</span>}</TableCell>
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
    </section>
  );
}

export function AdminVerifications() {
  const d = useDashboardData();
  const { done, node } = useFeedback();
  const people = d.users.filter((u) => u.role !== "patient");
  const patients = d.users.filter((u) => u.role === "patient");
  const pharmacies = d.pharmacies.filter((p) => p.status !== "verified");

  const setUser = (id: string, status: VerificationStatus, name: string) =>
    done(d.run("PATCH", `/api/users/${id}`, { status }), `${name} is now ${status}.`);
  const setPharmacy = (p: Pharmacy, status: VerificationStatus) =>
    done(d.run("PATCH", `/api/pharmacies/${p.id}`, { status }), `${p.name} is now ${status}.`);

  return (
    <>
      <PageHeader title="Verifications" description="In production these map to BMDC, Pharmacy Council and DGDA checks. Only approved doctors can issue prescriptions and only approved pharmacies can sell." />
      <div className="space-y-8">
        {node}
        <section>
          <SectionHeader title="Doctors & pharmacists" icon={Stethoscope} count={people.length} />
          <TableCard>
              <Table className="table-stack">
                <TableHeader>
                  <TableRow><TableHead>Name</TableHead><TableHead>Role</TableHead><TableHead>Reg. no.</TableHead><TableHead>Pharmacy</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {people.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell data-primary className="font-medium">{u.name}<div className="text-xs font-normal text-muted-foreground">{u.identifier}</div></TableCell>
                      <TableCell data-label="Role" className="capitalize">{u.role}</TableCell>
                      <TableCell data-label="Reg. no.">{u.registrationNo ?? "-"}</TableCell>
                      <TableCell data-label="Pharmacy">{u.pharmacyId ? d.pharmacies.find((p) => p.id === u.pharmacyId)?.name : "-"}</TableCell>
                      <TableCell data-label="Status"><StatusBadge status={u.status} /></TableCell>
                      <TableCell>
                        {u.status === "pending"
                          ? <Decision onDecide={(s) => setUser(u.id, s, u.name)} />
                          : <div className="flex justify-end"><SuspendToggle status={u.status} onDecide={(s) => setUser(u.id, s, u.name)} /></div>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          </TableCard>
        </section>

        <section>
          <SectionHeader title="Pharmacy licences" icon={Store} count={pharmacies.length} />
          {pharmacies.length === 0 ? (
            <EmptyState icon={Store}>No pharmacy is waiting for review.</EmptyState>
          ) : (
            <TableCard>
                <Table className="table-stack">
                  <TableHeader>
                    <TableRow><TableHead>Pharmacy</TableHead><TableHead>Licence</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {pharmacies.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell data-primary className="font-medium">{p.name}<div className="text-xs font-normal text-muted-foreground">{p.area ? `${p.area}, ` : ""}{p.city}</div></TableCell>
                        <TableCell data-label="Licence">{p.licenseNo}</TableCell>
                        <TableCell data-label="Status"><StatusBadge status={p.status} /></TableCell>
                        <TableCell>
                          {p.status === "pending"
                            ? <Decision onDecide={(s) => setPharmacy(p, s)} />
                            : <div className="flex justify-end"><SuspendToggle status={p.status} onDecide={(s) => setPharmacy(p, s)} /></div>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
            </TableCard>
          )}
        </section>

        <UploadedPrescriptions />

        <section>
          <SectionHeader title="Patients" icon={UserRound} count={patients.length} />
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
                      <TableCell><div className="flex justify-end"><SuspendToggle status={u.status} onDecide={(s) => setUser(u.id, s, u.name)} /></div></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
          </TableCard>
        </section>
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
  const { done, node } = useFeedback();
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  return (
    <>
      <PageHeader title="Pharmacies" description="Moderate pharmacies and their listings. Suspended pharmacies are removed from availability and cannot receive orders." />
      <div className="space-y-4">
        {node}
        <TableCard>
            <Table className="table-stack">
              <TableHeader>
                <TableRow><TableHead><span className="sr-only">Details</span></TableHead><TableHead>Pharmacy</TableHead><TableHead>City</TableHead><TableHead>Listings</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Action</TableHead></TableRow>
              </TableHeader>
              <TableBody>
                {d.pharmacies.map((p) => {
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
                        <TableCell data-primary className="font-medium">{p.name}<div className="text-xs font-normal text-muted-foreground">{p.licenseNo}</div></TableCell>
                        <TableCell data-label="City">{p.city}</TableCell>
                        <TableCell data-label="Listings" className="tabular-nums">{listings.length}</TableCell>
                        <TableCell data-label="Status"><StatusBadge status={p.status} /></TableCell>
                        <TableCell>
                          <div className="flex flex-wrap justify-end gap-2">
                            <Button size="sm" variant="ghost" className="mr-auto md:hidden" aria-expanded={isOpen} onClick={toggle}>
                              {isOpen ? <ChevronDown /> : <ChevronRight />} {isOpen ? "Hide details" : "Details"}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => { setOpen(p.id); setEditing(p.id); }}><Pencil /> Edit</Button>
                            {p.status === "pending" ? (
                              <Decision onDecide={(s) => done(d.run("PATCH", `/api/pharmacies/${p.id}`, { status: s }), `${p.name} is now ${s}.`)} />
                            ) : (
                              <SuspendToggle status={p.status} onDecide={(s) => done(d.run("PATCH", `/api/pharmacies/${p.id}`, { status: s }), `${p.name} is now ${s}.`)} />
                            )}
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
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setError(null);
    form.reset();
    onDone(`${text("brand")} ${text("strength")}`);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <div className="grid gap-3 sm:grid-cols-2">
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
        <Button type="submit" className="flex-1" disabled={busy}>{busy ? "Saving…" : medicine ? "Save changes" : "Add and send for review"}</Button>
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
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
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = d.medicines.filter((m) => !q || `${m.brand} ${m.generic} ${m.category}`.toLowerCase().includes(q));

  async function remove(m: Medicine) {
    const listings = d.stock.filter((s) => s.medicineId === m.id).length;
    if (!confirmAction(`Delete ${m.brand} ${m.strength}? It will also be removed from ${listings} pharmacy listing${listings === 1 ? "" : "s"}.`)) return;
    if (editing?.id === m.id) setEditing(null);
    await done(d.run("DELETE", `/api/medicines/${m.id}`), `${m.brand} deleted.`);
  }

  /** Opens the form with this medicine. Below xl the form sits under the table, so bring it into view. */
  function edit(m: Medicine) {
    setEditing(m);
    if (window.matchMedia("(max-width: 1279px)").matches) {
      setTimeout(() => document.getElementById("medicine-form")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }
  }

  return (
    <>
      <PageHeader
        title="Medicine database"
        description="Add a medicine with its basic details. It goes live after a verified doctor reviews it and supplies the cautions the AI layer uses."
        actions={<a href="#medicine-form" className={cn(buttonVariants(), "xl:hidden")}><Plus /> Add medicine</a>}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-3">
          {node}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchField value={query} onChange={setQuery} placeholder="Search medicines…" label="Search medicines" />
            <p className="text-xs text-muted-foreground">{shown.length} of {d.medicines.length} medicines</p>
          </div>
          {shown.length === 0 ? (
            <EmptyState icon={Pill}>No medicine matches “{query}”.</EmptyState>
          ) : (
            <TableCard>
              <Table className="table-stack">
                <TableHeader>
                  <TableRow><TableHead>Brand</TableHead><TableHead>Generic</TableHead><TableHead>Category</TableHead><TableHead>Type</TableHead><TableHead>Price</TableHead><TableHead>Doctor review</TableHead><TableHead className="text-right">Actions</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {shown.map((m) => (
                    <TableRow key={m.id} className={editing?.id === m.id ? "bg-muted/50" : undefined}>
                      <TableCell data-primary className="font-medium">
                        <span className="flex items-center gap-3 text-left">
                          <MedicineThumb medicine={m} className="size-10" />
                          {m.brand} {m.strength}
                        </span>
                      </TableCell>
                      <TableCell data-label="Generic">{m.generic}</TableCell>
                      <TableCell data-label="Category">{m.category}</TableCell>
                      <TableCell data-label="Type"><span className="inline-flex flex-wrap justify-end gap-1"><RxBadge rx={m.rx} />{m.rare && <Badge variant="outline">Rare</Badge>}</span></TableCell>
                      <TableCell data-label="Price" className="tabular-nums">{formatBDT(m.price)}</TableCell>
                      <TableCell data-label="Doctor review" className="whitespace-normal"><ReviewBadge medicine={m} reviewer={d.users.find((u) => u.id === m.review?.reviewedBy)?.name} /></TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => edit(m)}><Pencil /> Edit</Button>
                          <Button size="sm" variant="destructive" onClick={() => remove(m)} aria-label={`Delete ${m.brand}`}><Trash2 /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableCard>
          )}
        </div>

        <Card id="medicine-form" className="h-fit scroll-mt-20 xl:sticky xl:top-24">
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              {editing && <MedicineThumb medicine={editing} className="size-12 rounded-xl" />}
              {editing ? `Edit ${editing.brand}` : "Add medicine"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <MedicineForm
              key={editing?.id ?? "new"}
              medicine={editing ?? undefined}
              onCancel={editing ? () => setEditing(null) : undefined}
              onDone={(label) => { show("ok", `${label} ${editing ? "updated" : "added"}.`); setEditing(null); }}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export function AdminOrders() {
  const d = useDashboardData();
  const { done, node } = useFeedback();
  return (
    <>
      <PageHeader title="Orders" description="All orders across pharmacies. Admin can cancel suspicious orders." />
      <div className="space-y-4">
        {node}
        <OrdersTable
          orders={d.orders}
          show={{ patient: true, pharmacy: true }}
          actions={(o) =>
            ["delivered", "cancelled"].includes(o.status) ? null : (
              <Button size="sm" variant="destructive" onClick={() => confirmAction(`Cancel order ${o.id}?`) && done(d.run("PATCH", `/api/orders/${o.id}`, { status: "cancelled" }), `${o.id} cancelled.`)}>Cancel</Button>
            )
          }
        />
      </div>
    </>
  );
}
