"use client";

import { useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle, BadgeCheck, CheckCircle2, Clock, Inbox, LocateFixed, MapPin, Package, PackageCheck, PackageX, Pencil, Pill, Plus, Repeat, Save, Send, Store, Trash2, Truck, Wallet, Warehouse,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RxBadge, StatusBadge } from "@/components/shared/status-badge";
import { MedicineImageField, type ImageChange } from "@/components/medicine/medicine-image-field";
import { MedicineThumb } from "@/components/medicine/medicine-thumb";
import { useDecision, type DecisionText } from "@/components/dashboard/decision-dialog";
import { useDashboardData } from "@/components/dashboard/data-provider";
import {
  Callout, confirmAction, EmptyState, FilterTabs, MeterList, NextStepButton, Notice, OrdersTable, panelClass, RecentOrders, RefillBadge, RxFileLink, SearchField, SectionHeader, selectClass, TableCard,
  useFeedback,
} from "@/components/dashboard/shared";
import { bannerButton, Welcome, WelcomeChip } from "@/components/dashboard/welcome";
import { CITIES, formatBDT } from "@/lib/constants";
import { isPrescriptionValid, NEXT_STATUS } from "@/lib/rules";
import { cn } from "@/lib/utils";
import type { Medicine, Order, OrderStatus, StockItem } from "@/lib/types";

const OPEN = ["placed", "confirmed", "packed", "pre-order"];
const LOW_STOCK = 10;

function usePharmacist() {
  const d = useDashboardData();
  const pharmacy = d.pharmacies[0];
  const verified = d.me.status === "verified" && pharmacy?.status === "verified";
  // Orders placed from a refill subscription have their own page.
  const shopOrders = d.orders.filter((o) => !o.refillId);
  const refillOrders = d.orders.filter((o) => o.refillId);
  return { ...d, pharmacy, verified, shopOrders, refillOrders };
}

function StatusNotice({ verified, userStatus, pharmacyStatus }: { verified: boolean; userStatus: string; pharmacyStatus?: string }) {
  if (verified) return null;
  const text =
    userStatus === "pending" && pharmacyStatus === "verified"
      ? "Your pharmacist registration is pending. Your pharmacy is already live, so you cannot change its stock or fulfil orders until an admin verifies you."
      : userStatus === "pending"
      ? "Your pharmacist registration is pending. You can prepare your inventory, but you cannot fulfil orders until an admin verifies you."
      : userStatus !== "verified"
      ? `Your pharmacist account is ${userStatus}. You cannot change stock or fulfil orders. Contact the MediReach admin team.`
      :`Your pharmacy is ${pharmacyStatus ?? "not registered"}. It stays hidden from search and cannot receive orders until an admin verifies its licence.`;
  return <Callout tone="warn" icon={Clock}>{text}</Callout>;
}

/** How many orders stand at each step of the lifecycle. */
function OrderPipeline({ title, icon, orders, href, linkLabel }: { title: string; icon: LucideIcon; orders: Order[]; href: string; linkLabel: string }) {
  const count = (...statuses: OrderStatus[]) => orders.filter((o) => statuses.includes(o.status)).length;
  const steps = [
    { label: "New", hint: "placed or pre-order", value: count("placed", "pre-order"), icon: Inbox },
    { label: "Confirmed", hint: "to pack", value: count("confirmed"), icon: CheckCircle2 },
    { label: "Packed", hint: "out for delivery", value: count("packed"), icon: PackageCheck },
    { label: "Delivered", hint: "completed", value: count("delivered"), icon: Truck },
  ];
  return (
    <section>
      <SectionHeader title={title} icon={icon} href={href} linkLabel={linkLabel} />
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s.label} className={cn(panelClass, "p-3.5 sm:p-4", i === 0 && s.value > 0 && "ring-2 ring-amber-400/70")}>
            <p className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <s.icon className={cn("size-4", i === 0 && s.value > 0 ? "text-amber-600" : "text-primary")} /> {s.label}
            </p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">{s.value}</p>
            <p className="text-xs text-muted-foreground">{s.hint}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function PharmacistOverview() {
  const d = usePharmacist();
  if (!d.pharmacy) return <EmptyState icon={Store}>No pharmacy is linked to your account. Contact the admin team.</EmptyState>;
  const open = d.shopOrders.filter((o) => OPEN.includes(o.status));
  const newOrders = d.shopOrders.filter((o) => o.status === "placed" || o.status === "pre-order");
  const low = d.stock.filter((s) => s.quantity > 0 && s.quantity < LOW_STOCK);
  const out = d.stock.filter((s) => s.quantity === 0);
  // Money earned counts both kinds of order.
  const delivered = d.orders.filter((o) => o.status === "delivered");
  const revenue = delivered.reduce((s, o) => s + o.total, 0);
  const medicine = (id: string) => d.medicines.find((m) => m.id === id);
  const p = d.pharmacy;

  return (
    <div className="space-y-6">
      <Welcome
        blurb="Keep stock and prices current, check prescriptions on Rx items and move every order to the door."
        meta={
          <>
            <WelcomeChip><Store className="size-3.5" /> {p.name}</WelcomeChip>
            <WelcomeChip><MapPin className="size-3.5" /> {p.area ? `${p.area}, ` : ""}{p.city}</WelcomeChip>
            <WelcomeChip><BadgeCheck className="size-3.5" /> Lic. {p.licenseNo} · <span className="capitalize">{p.status}</span></WelcomeChip>
          </>
        }
        actions={
          <>
            <Link href="/pharmacist/orders" className={bannerButton.solid}><Package /> Open orders</Link>
            <Link href="/pharmacist/inventory" className={bannerButton.ghost}><Warehouse /> Inventory</Link>
          </>
        }
      />
      <StatusNotice verified={d.verified} userStatus={d.me.status} pharmacyStatus={p.status} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Medicines listed" value={d.stock.length} icon={Pill} href="/pharmacist/inventory" hint={`${out.length} out of stock`} />
        <StatCard label="Open orders" value={open.length} icon={Package} tone="amber" href="/pharmacist/orders" hint={`${newOrders.length} new`} />
        <StatCard label="Low stock" value={low.length + out.length} icon={PackageX} tone="rose" href="/pharmacist/inventory" hint={`under ${LOW_STOCK} units or out`} />
        <StatCard label="Delivered revenue" value={formatBDT(revenue)} icon={Wallet} tone="emerald" hint={`${delivered.length} orders`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <OrderPipeline title="Order pipeline" icon={Package} orders={d.shopOrders} href="/pharmacist/orders" linkLabel="Manage orders" />
          {d.refills.length + d.refillOrders.length > 0 && (
            <OrderPipeline title="Refill pipeline" icon={Repeat} orders={d.refillOrders} href="/pharmacist/refills" linkLabel="Manage refills" />
          )}

          <section>
            <SectionHeader title="Latest orders" icon={Inbox} href="/pharmacist/orders" linkLabel="All orders" />
            <RecentOrders orders={d.shopOrders.slice(0, 5)} show={{ patient: true }} empty="No orders yet. Orders appear here as soon as a patient buys from you." />
          </section>
        </div>

        <section className="min-w-0">
          <SectionHeader title="Restock soon" icon={PackageX} count={low.length + out.length} href="/pharmacist/inventory" linkLabel="Inventory" />
          {low.length + out.length === 0 ? (
            <EmptyState icon={CheckCircle2}>Stock levels look healthy. Nothing is under {LOW_STOCK} units.</EmptyState>
          ) : (
            <div className={cn(panelClass, "p-4")}>
              <MeterList
                label={`Units left, against the low-stock mark of ${LOW_STOCK}`}
                rows={[...out, ...low].slice(0, 8).map((s) => ({
                  key: s.medicineId,
                  label: (
                    <span className="flex min-w-0 items-center gap-2">
                      <MedicineThumb medicine={medicine(s.medicineId)} className="size-6 rounded-md" px={24} />
                      <span className="truncate">{medicine(s.medicineId)?.brand ?? "Removed medicine"}</span>
                    </span>
                  ),
                  value: s.quantity,
                  max: LOW_STOCK,
                  figure: s.quantity === 0 ? "Out of stock" : `${s.quantity} left`,
                  tone: s.quantity === 0 ? "danger" : "warn",
                }))}
              />
              {low.length + out.length > 8 && <p className="mt-3 text-xs text-muted-foreground">+{low.length + out.length - 8} more in your inventory</p>}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function StockRow({ item, medicine, name, sub, onSave, onRemove }: { item: StockItem; medicine: Medicine; name: string; sub: string; onSave: (qty: number, price: number) => void; onRemove: () => void }) {
  const [qty, setQty] = useState(String(item.quantity));
  const [price, setPrice] = useState(String(item.price));
  const dirty = Number(qty) !== item.quantity || Number(price) !== item.price;
  const invalid = !(Number(qty) >= 0) || !(Number(price) >= 0) || qty === "" || price === "";
  return (
    <TableRow>
      <TableCell data-primary className="font-medium">
        <div className="flex items-center gap-3 text-left">
          <MedicineThumb medicine={medicine} className="size-10" />
          <div className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              {name}
              {item.quantity === 0 ? (
                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-800 dark:bg-red-950 dark:text-red-300">Out of stock</span>
              ) : item.quantity < LOW_STOCK ? (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">Low</span>
              ) : null}
            </span>
            <div className="text-xs font-normal text-muted-foreground">{sub}</div>
          </div>
        </div>
      </TableCell>
      <TableCell data-label="Quantity"><Input type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} className="h-9 w-24" aria-label={`Quantity of ${name}`} /></TableCell>
      <TableCell data-label="Price (৳)"><Input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} className="h-9 w-24" aria-label={`Price of ${name}`} /></TableCell>
      <TableCell className="text-right">
        <div className="flex justify-end gap-2">
          <Button size="sm" disabled={!dirty || invalid} onClick={() => onSave(Number(qty), Number(price))}><Save /> Save</Button>
          <Button size="sm" variant="destructive" onClick={onRemove} aria-label={`Remove ${name}`}><Trash2 /></Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

/** Identity, price and type only. The reviewing doctor adds description, uses, cautions and interactions. */
function ProposalForm({ medicine, onDone, onCancel }: { medicine?: Medicine; onDone: () => void; onCancel?: () => void }) {
  const { run } = useDashboardData();
  const report = useDecision();
  const [image, setImage] = useState<ImageChange>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const label = `${text("brand")} ${text("strength")}`;
    setBusy(true);
    const r = await report(run(medicine ? "PATCH" : "POST", medicine ? `/api/medicines/${medicine.id}` : "/api/medicines", {
      brand: text("brand"), generic: text("generic"), strength: text("strength"), form: text("form"),
      manufacturer: text("manufacturer"), category: text("category"), price: Number(f.get("price")),
      ingredients: text("ingredients"), rx: f.get("rx") === "on", rare: f.get("rare") === "on",
      quantity: Number(f.get("quantity")),
      imageData: image,
    }), { loading: `Sending ${label}…`, success: `${label} sent for doctor review. It joins your inventory once approved.` });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setError(null);
    form.reset();
    setImage(undefined);
    onDone();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" noValidate>
      <MedicineImageField medicine={medicine} value={image} onChange={setImage} />
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor="pm-brand">Brand</Label><Input id="pm-brand" name="brand" defaultValue={medicine?.brand} required /></div>
        <div className="space-y-1.5"><Label htmlFor="pm-generic">Generic</Label><Input id="pm-generic" name="generic" defaultValue={medicine?.generic} required /></div>
        <div className="space-y-1.5"><Label htmlFor="pm-strength">Strength</Label><Input id="pm-strength" name="strength" placeholder="500 mg" defaultValue={medicine?.strength} required /></div>
        <div className="space-y-1.5">
          <Label htmlFor="pm-form">Form</Label>
          <select id="pm-form" name="form" className={selectClass} defaultValue={medicine?.form}>{["Tablet", "Capsule", "Syrup", "Injection"].map((f) => <option key={f}>{f}</option>)}</select>
        </div>
        <div className="space-y-1.5"><Label htmlFor="pm-maker">Manufacturer</Label><Input id="pm-maker" name="manufacturer" defaultValue={medicine?.manufacturer} required /></div>
        <div className="space-y-1.5"><Label htmlFor="pm-category">Category</Label><Input id="pm-category" name="category" defaultValue={medicine?.category} required /></div>
        <div className="space-y-1.5"><Label htmlFor="pm-price">Price (৳)</Label><Input id="pm-price" name="price" type="number" min={0} defaultValue={medicine?.price} required /></div>
        <div className="space-y-1.5"><Label htmlFor="pm-quantity">Quantity in stock</Label><Input id="pm-quantity" name="quantity" type="number" min={0} placeholder="0" defaultValue={medicine?.submittedQuantity} /></div>
        <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="pm-ingredients">Ingredients</Label><Input id="pm-ingredients" name="ingredients" placeholder="comma separated" defaultValue={medicine?.ingredients.join(", ")} /></div>
      </div>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-1.5"><input type="checkbox" name="rx" defaultChecked={medicine?.rx} /> Rx only</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" name="rare" defaultChecked={medicine?.rare} /> Rare</label>
      </div>
      {error && <Notice kind="err">{error}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={busy}><Send /> {busy ? "Sending…" : medicine ? "Send again" : "Send for doctor review"}</Button>
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  );
}

export function PharmacistInventory() {
  const d = usePharmacist();
  // The result shows in a pop-up: the form and the list can be far apart on the page.
  const report = useDecision();
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [query, setQuery] = useState("");
  const [medicineId, setMedicineId] = useState("");
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");

  if (!d.pharmacy) return <EmptyState icon={Store}>No pharmacy is linked to your account.</EmptyState>;

  const listed = new Set(d.stock.map((s) => s.medicineId));
  const unlisted = d.medicines.filter((m) => !listed.has(m.id));
  const q = query.trim().toLowerCase();
  const rows = d.stock
    .map((s) => ({ s, m: d.medicines.find((m) => m.id === s.medicineId) }))
    .filter((r): r is { s: StockItem; m: NonNullable<typeof r.m> } => Boolean(r.m))
    .filter(({ m }) => !q || `${m.brand} ${m.generic} ${m.category}`.toLowerCase().includes(q))
    .sort((a, b) => a.m.brand.localeCompare(b.m.brand));

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const m = d.medicines.find((x) => x.id === medicineId);
    if (!m) return;
    const name = `${m.brand} ${m.strength}`;
    const r = await report(d.run("POST", "/api/stock", { medicineId, quantity: Number(qty), price: Number(price) }), { loading: `Adding ${name}…`, success: `${name} is now in your inventory.` });
    if (r.ok) { setMedicineId(""); setQty(""); setPrice(""); }
  }

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Quantity and price shown to customers. Quantity 0 hides you from availability for that medicine."
        actions={<a href="#add-listing" className={cn(buttonVariants(), "xl:hidden")}><Plus /> Add listing</a>}
      />
      <div className="space-y-4">
        <StatusNotice verified={d.verified} userStatus={d.me.status} pharmacyStatus={d.pharmacy.status} />
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SearchField value={query} onChange={setQuery} placeholder="Search your listings…" label="Search inventory" />
              <p className="text-xs text-muted-foreground">{rows.length} of {d.stock.length} listings</p>
            </div>
            {rows.length === 0 ? (
              <EmptyState icon={Warehouse}>{d.stock.length === 0 ? "No medicines listed yet. Add your first listing." : `No listing matches “${query}”.`}</EmptyState>
            ) : (
              <TableCard>
                  <Table className="table-stack">
                    <TableHeader>
                      <TableRow><TableHead>Medicine</TableHead><TableHead>Quantity</TableHead><TableHead>Price (৳)</TableHead><TableHead className="text-right">Actions</TableHead></TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map(({ s, m }) => (
                        <StockRow
                          key={`${s.medicineId}:${s.quantity}:${s.price}`}
                          item={s}
                          medicine={m}
                          name={`${m.brand} ${m.strength}`}
                          sub={`${m.generic}${m.rx ? " · Rx" : ""}${m.rare ? " · rare" : ""}`}
                          onSave={(quantity, newPrice) => report(d.run("POST", "/api/stock", { medicineId: m.id, quantity, price: newPrice }), { loading: `Saving ${m.brand}…`, success: `${m.brand} updated.` })}
                          onRemove={() => confirmAction(`Remove ${m.brand} from your inventory?`) && report(d.run("DELETE", `/api/stock/${m.id}`), { loading: `Removing ${m.brand}…`, success: `${m.brand} removed.` })}
                        />
                      ))}
                    </TableBody>
                  </Table>
              </TableCard>
            )}

            {d.pendingMedicines.length > 0 && (
              <section className="pt-3">
                <SectionHeader title="Your proposed medicines" icon={Send} count={d.pendingMedicines.length} />
                <TableCard>
                    <Table className="table-stack">
                      <TableHeader>
                        <TableRow><TableHead>Medicine</TableHead><TableHead>Status</TableHead><TableHead>Doctor&apos;s note</TableHead><TableHead className="text-right">Actions</TableHead></TableRow>
                      </TableHeader>
                      <TableBody>
                        {d.pendingMedicines.map((m) => (
                          <TableRow key={m.id} className={editing?.id === m.id ? "bg-muted/50" : undefined}>
                            <TableCell data-primary className="font-medium">
                              <div className="flex items-center gap-3 text-left">
                                <MedicineThumb medicine={m} className="size-10" />
                                <div className="min-w-0">
                                  {m.brand} {m.strength}
                                  <div className="space-x-1 text-xs font-normal text-muted-foreground">{m.generic} · {m.form} <RxBadge rx={m.rx} /></div>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell data-label="Status"><StatusBadge status={m.review?.status ?? "pending"} /></TableCell>
                            <TableCell data-label="Doctor's note" className="max-w-64 whitespace-normal text-sm text-muted-foreground max-md:max-w-none">
                              {m.review?.status === "rejected" ? m.review.note : "Waiting for a verified doctor. It joins your inventory once approved."}
                            </TableCell>
                            <TableCell className="text-right">
                              {m.review?.status === "rejected" && (
                                <Button size="sm" variant="outline" onClick={() => { setEditing(m); setTimeout(() => document.getElementById("propose")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50); }}>
                                  <Pencil /> Fix &amp; resend
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                </TableCard>
              </section>
            )}
          </div>

          <div className="space-y-6">
            <Card id="add-listing" className="h-fit scroll-mt-20">
              <CardHeader><CardTitle className="flex items-center gap-2"><Plus className="size-4 text-primary" /> Add listing</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={add} className="space-y-3" noValidate>
                  <div className="space-y-1.5">
                    <Label htmlFor="st-med">Medicine</Label>
                    <div className="flex items-center gap-2">
                      <MedicineThumb medicine={d.medicines.find((m) => m.id === medicineId)} className="size-10" />
                      <select
                        id="st-med" className={selectClass} value={medicineId}
                        onChange={(e) => { setMedicineId(e.target.value); setPrice(String(d.medicines.find((m) => m.id === e.target.value)?.price ?? "")); }}
                      >
                        <option value="">{unlisted.length ? "Select medicine…" : "Everything is already listed"}</option>
                        {unlisted.map((m) => <option key={m.id} value={m.id}>{m.brand} {m.strength} - {m.generic}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label htmlFor="st-qty">Quantity</Label><Input id="st-qty" type="number" min={0} className="h-10" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
                    <div className="space-y-1.5"><Label htmlFor="st-price">Price (৳)</Label><Input id="st-price" type="number" min={0} className="h-10" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
                  </div>
                  <Button type="submit" className="h-10 w-full" disabled={!medicineId || qty === "" || price === ""}>Add to inventory</Button>
                </form>
              </CardContent>
            </Card>

            <Card id="propose" className="h-fit scroll-mt-20">
              <CardHeader><CardTitle className="flex items-center gap-2"><Pill className="size-4 text-primary" /> {editing ? `Fix ${editing.brand}` : "Medicine not listed?"}</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {d.me.status !== "verified" ? (
                  <p className="text-sm text-muted-foreground">You can propose a new medicine once an admin verifies your registration.</p>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">
                      Send it for review. A verified doctor adds the clinical details and approves it. After that it joins your inventory and customers can buy it.
                    </p>
                    <ProposalForm
                      key={editing?.id ?? "new"}
                      medicine={editing ?? undefined}
                      onCancel={editing ? () => setEditing(null) : undefined}
                      onDone={() => setEditing(null)}
                    />
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}

const FILTERS = [
  { key: "open", label: "Open" },
  { key: "delivered", label: "Delivered" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
] as const;

/**
 * Patients' requests for automatic refill orders from this pharmacy. Accepting one means its order is
 * placed on each due date and lands in the refill order queue, where it is confirmed like any other.
 */
function RefillRequests() {
  const d = usePharmacist();
  const report = useDecision();
  if (d.refills.length === 0) return null;
  // New requests first, then ongoing refills by next date.
  const rows = [...d.refills].sort((a, b) => Number(a.approval === "accepted") - Number(b.approval === "accepted") || a.nextDate.localeCompare(b.nextDate));
  const waiting = d.refills.filter((r) => r.approval !== "accepted").length;
  const decide = (id: string, decision: "accepted" | "declined", text: DecisionText) => report(d.run("PATCH", `/api/refills/${id}/approval`, { decision }), text);

  return (
    <section className="space-y-3">
      <SectionHeader title="Auto-refill subscriptions" icon={Repeat} count={d.refills.length} />
      {waiting > 0 && (
        <Callout tone="warn" icon={Repeat} title={`${waiting} new auto-refill request${waiting === 1 ? "" : "s"}`}>
          Accept to have the order placed with you on each due date. The patient pays it, then you still confirm, pack and deliver every order.
        </Callout>
      )}
      <ul className={cn(panelClass, "divide-y")}>
        {rows.map((r) => {
          const m = d.medicines.find((x) => x.id === r.medicineId);
          const patient = d.users.find((u) => u.id === r.patientId)?.name ?? "Patient";
          const name = m ? `${m.brand} ${m.strength}` : "Removed medicine";
          const accepted = r.approval === "accepted";
          return (
            <li key={r.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <MedicineThumb medicine={m} />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                    {name} ×{r.quantity}
                    {m?.rx && <RxBadge rx />}
                    <RefillBadge refill={r} party="pharmacy" />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {patient} · every {r.everyDays} days · {accepted ? `next order ${r.nextDate}` : `first due ${r.nextDate}`}
                    {accepted && r.approvalAt && ` · accepted ${r.approvalAt}`}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap justify-end gap-2">
                {accepted ? (
                  <Button
                    size="sm" variant="outline" disabled={!d.verified}
                    onClick={() => confirmAction(`Stop automatic orders of ${name} for ${patient}? They will have to order each refill themselves.`) && decide(r.id, "declined", { loading: "Stopping auto-refill…", success: "Auto-refill stopped." })}
                  >
                    Stop
                  </Button>
                ) : (
                  <>
                    <Button size="sm" disabled={!d.verified} onClick={() => decide(r.id, "accepted", { loading: "Accepting request…", success: `Accepted. ${name} for ${patient} is now an ongoing refill.` })}>Accept</Button>
                    <Button
                      size="sm" variant="destructive" disabled={!d.verified}
                      onClick={() => confirmAction(`Decline automatic orders of ${name} for ${patient}?`) && decide(r.id, "declined", { loading: "Declining request…", success: "Request declined." })}
                    >
                      Decline
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Orders with their status filter and the buttons that move each one through the lifecycle. */
function OrderQueue({ orders, empty }: { orders: Order[]; empty: string }) {
  const d = usePharmacist();
  const report = useDecision();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("open");

  const shown = orders.filter((o) => (filter === "all" ? true : filter === "open" ? OPEN.includes(o.status) : o.status === filter));

  /** Compliance: every Rx-only line must be covered by a valid prescription of that patient. */
  function rxCheck(o: Order) {
    const rxLines = o.lines.map((l) => d.medicines.find((m) => m.id === l.medicineId)).filter((m) => m?.rx);
    if (rxLines.length === 0) return null;
    const covering = d.prescriptions.filter((r) => r.patientId === o.patientId && isPrescriptionValid(r));
    const missing = rxLines.filter((m) => !covering.some((r) => r.items.some((i) => i.medicineId === m!.id)));
    // Uploaded copies the pharmacist can open and compare with the medicine handed over.
    const copies = covering.filter((r) => r.uploaded && r.items.some((i) => rxLines.some((m) => m!.id === i.medicineId)));
    return missing.length === 0 ? (
      <div className="mt-1 space-y-0.5 text-xs">
        <p className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-3" /> Prescription verified</p>
        {copies.map((r) => <RxFileLink key={r.id} rx={r} />)}
      </div>
    ) : (
      <p className="mt-1 flex items-center gap-1 text-xs text-destructive"><AlertTriangle className="size-3" /> No valid prescription: {missing.map((m) => m!.brand).join(", ")}</p>
    );
  }

  return (
    <div className="space-y-4">
      <FilterTabs
        label="Order filter"
        value={filter}
        onChange={setFilter}
        items={FILTERS.map((f) => ({
          key: f.key,
          label: f.label,
          count: orders.filter((o) => (f.key === "all" ? true : f.key === "open" ? OPEN.includes(o.status) : o.status === f.key)).length,
        }))}
      />
      <OrdersTable
        orders={shown}
        show={{ patient: true }}
        empty={empty}
        note={rxCheck}
        actions={(o) => {
          if (!NEXT_STATUS[o.status]) return <StatusBadge status={o.status} />;
          return (
            <>
              <NextStepButton order={o} disabled={!d.verified} />
              <Button size="sm" variant="destructive" disabled={!d.verified} onClick={() => confirmAction(`Reject order ${o.id}?`) && report(d.run("PATCH", `/api/orders/${o.id}`, { status: "cancelled" }), { loading: `Rejecting ${o.id}…`, success: `${o.id} cancelled.` })}>Reject</Button>
            </>
          );
        }}
      />
    </div>
  );
}

export function PharmacistOrders() {
  const d = usePharmacist();
  return (
    <>
      <PageHeader title="Orders" description="Receive orders, check prescriptions on Rx-only items and move each paid order through fulfilment." />
      <div className="space-y-4">
        <StatusNotice verified={d.verified} userStatus={d.me.status} pharmacyStatus={d.pharmacy?.status} />
        <OrderQueue orders={d.shopOrders} empty="No orders in this view." />
      </div>
    </>
  );
}

export function PharmacistRefills() {
  const d = usePharmacist();
  return (
    <>
      <PageHeader title="Refill orders" description="Answer auto-refill requests and move each paid refill order through fulfilment." />
      <div className="space-y-6">
        <StatusNotice verified={d.verified} userStatus={d.me.status} pharmacyStatus={d.pharmacy?.status} />
        <RefillRequests />
        <section>
          <SectionHeader title="Refill orders" icon={Package} count={d.refillOrders.length} />
          <OrderQueue orders={d.refillOrders} empty="No refill orders in this view. An accepted refill places its order on the due date." />
        </section>
      </div>
    </>
  );
}

export function PharmacistProfile() {
  const d = usePharmacist();
  const { done, show, node } = useFeedback();
  const p = d.pharmacy;
  const [form, setForm] = useState(() => ({
    name: p?.name ?? "", city: p?.city ?? "Dhaka", area: p?.area ?? "", address: p?.address ?? "", phone: p?.phone ?? "",
    lat: p?.lat?.toString() ?? "", lng: p?.lng?.toString() ?? "",
  }));
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  if (!p) return <EmptyState icon={Store}>No pharmacy is linked to your account.</EmptyState>;

  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  /** Fills the map position from the device. Meant to be used while standing in the pharmacy. */
  function fillFromDevice() {
    if (!("geolocation" in navigator)) return show("err", "Your browser cannot share its location.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        setForm((f) => ({ ...f, lat: coords.latitude.toFixed(6), lng: coords.longitude.toFixed(6) }));
      },
      () => { setLocating(false); show("err", "Could not read your location. Type the coordinates instead."); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { lat, lng, ...details } = form;
    const hasLat = lat.trim() !== "", hasLng = lng.trim() !== "";
    if (hasLat !== hasLng) return show("err", "Enter both latitude and longitude, or leave both empty.");
    setBusy(true);
    const location = hasLat ? { lat: Number(lat), lng: Number(lng) } : { lat: null, lng: null };
    await done(d.run("PATCH", `/api/pharmacies/${p!.id}`, { ...details, ...location }), "Pharmacy details saved.");
    setBusy(false);
  }

  return (
    <>
      <PageHeader title="My pharmacy" description="The name, phone and location customers see when they look for medicine nearby." />
      <div className="space-y-4">
        <StatusNotice verified={d.verified} userStatus={d.me.status} pharmacyStatus={p.status} />
        <Card className="max-w-2xl">
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <span>Licence {p.licenseNo}</span>
              <StatusBadge status={p.status} />
              {p.rating > 0 && <span>Rating {p.rating}</span>}
            </div>
            {node}
            <form onSubmit={save} className="grid gap-4 sm:grid-cols-2" noValidate>
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="ph-name">Pharmacy name</Label><Input id="ph-name" className="h-10" value={form.name} onChange={(e) => set("name", e.target.value)} /></div>
              <div className="space-y-1.5">
                <Label htmlFor="ph-city">City</Label>
                <select id="ph-city" className={selectClass} value={form.city} onChange={(e) => set("city", e.target.value)}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="ph-area">Area</Label><Input id="ph-area" className="h-10" value={form.area} onChange={(e) => set("area", e.target.value)} placeholder="e.g. Dhanmondi" /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="ph-addr">Street address</Label><Input id="ph-addr" className="h-10" value={form.address} onChange={(e) => set("address", e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="ph-phone">Phone</Label><Input id="ph-phone" className="h-10" value={form.phone} onChange={(e) => set("phone", e.target.value)} /></div>
              <fieldset className="space-y-2 sm:col-span-2">
                <legend className="text-sm font-medium">Map position</legend>
                <p className="text-xs text-muted-foreground">Used for &ldquo;Near me&rdquo; search. Without it, customers see the distance to the city centre.</p>
                <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <Input aria-label="Latitude" className="h-10" inputMode="decimal" value={form.lat} onChange={(e) => set("lat", e.target.value)} placeholder="Latitude, e.g. 23.7461" />
                  <Input aria-label="Longitude" className="h-10" inputMode="decimal" value={form.lng} onChange={(e) => set("lng", e.target.value)} placeholder="Longitude, e.g. 90.3742" />
                  <Button type="button" variant="outline" className="h-10" onClick={fillFromDevice} disabled={locating}><LocateFixed /> {locating ? "Locating…" : "Use my location"}</Button>
                </div>
              </fieldset>
              <div className="sm:col-span-2"><Button type="submit" className="h-10" disabled={busy || !form.name.trim()}>{busy ? "Saving…" : "Save changes"}</Button></div>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
