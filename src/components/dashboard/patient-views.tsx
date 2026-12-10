"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { ArrowRight, CalendarCheck, FileText, Package, Pause, Pencil, Pill, Play, Plus, Repeat, Search, ShoppingCart, Stethoscope, Trash2, Upload, Wallet, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/shared/page-header";
import { RxBadge, StatusBadge } from "@/components/shared/status-badge";
import { useCart } from "@/components/cart/cart-provider";
import { Avatar } from "@/components/consult/parts";
import { MedicineThumb } from "@/components/medicine/medicine-thumb";
import { useDashboardData, type DashboardData } from "@/components/dashboard/data-provider";
import { useDecision } from "@/components/dashboard/decision-dialog";
import {
  confirmAction, EmptyState, MeterList, Notice, OrderTracker, panelClass, PaymentBadge, RefillBadge, RX_STATE, RxFileLink, SectionHeader,
  selectClass, useFeedback,
} from "@/components/dashboard/shared";
import { PrescriptionForm } from "@/components/dashboard/prescription-form";
import { bannerButton, Welcome } from "@/components/dashboard/welcome";
import { formatBDT } from "@/lib/constants";
import { formatDay, isLive, MODE_LABEL } from "@/lib/consult";
import { doctorImage } from "@/lib/images";
import { addDays, coversTotal, isPrescriptionValid, needsPayment, prescriptionState, refillState, today, type PrescriptionState, type RefillState } from "@/lib/rules";
import { cn } from "@/lib/utils";
import type { Order, Prescription, Refill } from "@/lib/types";

const IN_PROGRESS = ["placed", "confirmed", "packed", "pre-order"];

const byWhen = (a: { date: string; time: string }, b: { date: string; time: string }) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);

/** Whole days from today to an ISO date (negative when it is in the past). */
const daysUntil = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000);

/** One line of the overview: one topic, its most important fact and where to go next. */
interface CareRow {
  icon: LucideIcon;
  /** Shown instead of the icon when the row is about a doctor. */
  doctor?: { id: string; name: string };
  title: string;
  detail: string;
  href: string;
  action: string;
  /** "urgent" needs the patient soon; "idle" means there is nothing here yet. */
  state: "urgent" | "active" | "idle";
}

const CARE_ICON: Record<CareRow["state"], string> = {
  urgent: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  active: "bg-primary/10 text-primary",
  idle: "bg-muted text-muted-foreground",
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The next confirmed visit, else the earliest request still waiting for the doctor. */
function visitRow({ appointments, users }: DashboardData): CareRow {
  const sorted = [...appointments].sort(byWhen);
  const live = sorted.filter(isLive);
  const visit = live[0] ?? sorted.find((a) => a.status === "requested");
  if (!visit) {
    return { icon: CalendarCheck, state: "idle", title: "No visit booked", detail: "Describe your problem and we suggest the right doctor.", href: "/patient/doctors", action: "Book a visit" };
  }
  const name = users.find((u) => u.id === visit.doctorId)?.name ?? "your doctor";
  const left = daysUntil(visit.date);
  const slot = `${left === 0 ? "Today" : left === 1 ? "Tomorrow" : formatDay(visit.date)}, ${visit.time}`;
  const doctor = { id: visit.doctorId, name };
  if (!isLive(visit)) {
    return { icon: CalendarCheck, doctor, state: "active", title: `Visit requested with ${name}`, detail: `${slot} · waiting for the doctor to confirm`, href: "/patient/appointments", action: "View" };
  }
  const more = live.length > 1 ? ` · ${live.length - 1} more booked` : "";
  return {
    icon: CalendarCheck, doctor, state: left === 0 ? "urgent" : "active", title: `Visit with ${name}`, detail: `${slot} · ${MODE_LABEL[visit.mode]}${more}`,
    href: `/patient/appointments/${visit.id}`, action: "Open visit",
  };
}

function orderRow({ orders }: DashboardData): CareRow {
  const open = orders.filter((o) => IN_PROGRESS.includes(o.status));
  const unpaid = open.filter(needsPayment);
  if (unpaid.length > 0) {
    return { icon: Wallet, state: "urgent", title: `${plural(unpaid.length, "order")} to pay`, detail: "The pharmacy starts once you have paid.", href: "/patient/orders", action: "Pay now" };
  }
  if (open.length > 0) {
    const shown = open.slice(0, 2).map((o) => `${o.id} ${o.status}`);
    if (open.length > 2) shown.push(`${open.length - 2} more`);
    return { icon: Package, state: "active", title: `${plural(open.length, "order")} in progress`, detail: shown.join(" · "), href: "/patient/orders", action: "Track" };
  }
  return orders.length > 0
    ? { icon: Package, state: "idle", title: "No orders in progress", detail: `${plural(orders.length, "past order")}.`, href: "/patient/orders", action: "View orders" }
    : { icon: Package, state: "idle", title: "No orders yet", detail: "Search for a medicine and see which pharmacy stocks it.", href: "/medicines", action: "Find a medicine" };
}

function refillRow({ refills, medicines }: DashboardData): CareRow {
  const active = refills.filter((r) => r.active).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const base = { icon: Repeat, href: "/patient/refills" };
  if (active.length === 0) {
    return { ...base, state: "idle", title: "No refills set up", detail: "Get a reminder before a regular medicine runs out.", action: "Add a refill" };
  }
  const brand = (r: Refill) => medicines.find((m) => m.id === r.medicineId)?.brand ?? "Removed medicine";
  const due = active.filter((r) => r.nextDate <= addDays(today(), 7));
  if (due.length > 1) {
    return { ...base, state: "urgent", title: `${due.length} refills due this week`, detail: due.map(brand).join(", "), action: "Manage" };
  }
  const left = daysUntil(active[0].nextDate);
  const others = active.length - 1;
  return {
    ...base,
    state: due.length > 0 ? "urgent" : "active",
    title: `${brand(active[0])} refill is due ${left <= 0 ? "now" : left === 1 ? "tomorrow" : `in ${left} days`}`,
    detail: others > 0 ? `${plural(others, "other refill")} active` : `Repeats every ${active[0].everyDays} days`,
    action: "Manage",
  };
}

function prescriptionRow({ prescriptions }: DashboardData): CareRow {
  const base = { icon: FileText, href: "/patient/prescriptions" };
  const upload = { href: "/patient/prescriptions?upload=1", action: "Upload" };
  const latest = prescriptions[0];
  if (!latest) return { ...base, ...upload, state: "idle", title: "No prescriptions yet", detail: "Upload a copy or ask your doctor to issue one." };

  const valid = prescriptions.filter(isPrescriptionValid);
  const state = prescriptionState(latest);
  if (valid.length > 0) {
    const detail = state === "pending" ? `${latest.id} is waiting for admin review`
      : state === "rejected" || state === "suspended" ? `${latest.id} was ${state}`
      : `${valid[0].diagnosis || valid[0].id} · valid until ${formatDay(valid[0].validUntil)}`;
    return { ...base, state: "active", title: plural(valid.length, "valid prescription"), detail, action: "View" };
  }
  if (state === "pending") return { ...base, state: "active", title: "Prescription in review", detail: `An admin is checking ${latest.id}.`, action: "View" };
  if (state === "rejected") return { ...base, state: "urgent", title: "Prescription rejected", detail: `See why ${latest.id} was rejected, then upload a clearer copy.`, action: "View" };
  if (state === "suspended") return { ...base, state: "urgent", title: "Prescription suspended", detail: `See why an admin suspended ${latest.id}.`, action: "View" };
  return { ...base, ...upload, state: "idle", title: "No valid prescription", detail: `${latest.id} expired on ${formatDay(latest.validUntil)}.` };
}

/**
 * The patient's home: a greeting, then one row per topic. Lists and details live on the topic's own page,
 * so keep new content there and surface only the fact that matters most here.
 */
export function PatientOverview() {
  const d = useDashboardData();
  const rows = [visitRow(d), orderRow(d), refillRow(d), prescriptionRow(d)];

  return (
    <div className="space-y-6">
      <Welcome
        blurb="Here is where your care stands today."
        actions={
          <>
            <Link href="/patient/doctors" className={bannerButton.solid}><Stethoscope /> Find a doctor</Link>
            <Link href="/medicines" className={bannerButton.ghost}><Search /> Find a medicine</Link>
          </>
        }
      />

      <section>
        <SectionHeader title="Your care" />
        <ul className={cn(panelClass, "divide-y")}>
          {rows.map(({ icon: Icon, doctor, title, detail, href, action, state }, i) => (
            <li key={i}>
              <Link
                href={href}
                className="group flex items-center gap-3 px-4 py-4 transition-colors hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:gap-4 sm:px-5"
              >
                {doctor ? (
                  <Avatar name={doctor.name} src={doctorImage(doctor.id, 160)} className={cn(state === "urgent" && "ring-2 ring-amber-500")} />
                ) : (
                  <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", CARE_ICON[state])}><Icon className="size-5" /></span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">{title}</span>
                  <span className={cn("mt-0.5 line-clamp-2 text-sm", state === "urgent" ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>{detail}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-primary">
                  <span className="max-sm:sr-only">{action}</span>
                  <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/**
 * Cheapest in-stock listing in the patient's city, else the cheapest anywhere.
 * With no stock at all, falls back to a verified pharmacy in the city so the order becomes a pre-order.
 */
function pickListing(medicineId: string, d: DashboardData) {
  const city = d.me.city;
  const verified = new Map(d.pharmacies.map((p) => [p.id, p]));
  const rows = d.stock
    .filter((s) => s.medicineId === medicineId && s.quantity > 0 && verified.has(s.pharmacyId))
    .sort((a, b) => a.price - b.price);
  const hit = rows.find((s) => verified.get(s.pharmacyId)!.city === city) ?? rows[0];
  if (hit) return { pharmacy: verified.get(hit.pharmacyId)!, price: hit.price };
  const fallback = d.pharmacies.find((p) => p.city === city) ?? d.pharmacies[0];
  const medicine = d.medicines.find((m) => m.id === medicineId);
  return fallback && medicine ? { pharmacy: fallback, price: medicine.price } : null;
}

/** Usable prescriptions first, then those that need the patient or an admin, then old ones. */
const RX_ORDER: PrescriptionState[] = ["valid", "pending", "rejected", "suspended", "expired"];

/** "30 Dec 2026" */
const longDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function rxDateLine(rx: Prescription, state: PrescriptionState) {
  if (state === "valid") return `Valid until ${longDate(rx.validUntil)}`;
  if (state === "expired") return `Expired ${longDate(rx.validUntil)}`;
  return `Dated ${longDate(rx.issuedAt)}`;
}

function PrescriptionCard({ rx, onOrder, onDelete }: { rx: Prescription; onOrder: () => void; onDelete: () => void }) {
  const { medicines, users } = useDashboardData();
  const state = prescriptionState(rx);
  const doctor = rx.uploaded ? rx.doctorName || "Uploaded copy" : users.find((u) => u.id === rx.doctorId)?.name ?? "Doctor";
  return (
    <article className={cn(panelClass, "flex flex-col gap-4 p-5", state === "expired" && "bg-card/50")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="leading-snug font-semibold">{rx.diagnosis || "Prescription"}</h2>
          <p className="text-xs text-muted-foreground">{doctor} · {rx.id}</p>
        </div>
        <Badge variant={RX_STATE[state].variant} className="shrink-0">{RX_STATE[state].label}</Badge>
      </div>

      <ul className="space-y-3 text-sm">
        {rx.items.map((i) => {
          const m = medicines.find((x) => x.id === i.medicineId);
          return (
            <li key={i.medicineId} className="flex items-center gap-3">
              <MedicineThumb medicine={m} className="size-10" />
              <div className="min-w-0">
                <p className="font-medium">{m ? `${m.brand} ${m.strength}` : "Removed medicine"}</p>
                <p className="text-xs text-muted-foreground">{i.dose} · {i.days} days</p>
              </div>
            </li>
          );
        })}
      </ul>

      {rx.review?.status === "rejected" && rx.review.note && (
        <Notice kind="err">{rx.review.note}. Delete this copy and upload a clearer one.</Notice>
      )}
      {rx.review?.status === "suspended" && rx.review.note && <Notice kind="err">Suspended by the admin: {rx.review.note}</Notice>}
      {rx.fileName && <div className="text-sm"><RxFileLink rx={rx} /></div>}

      <div className="mt-auto flex items-center justify-between gap-3 border-t pt-4">
        <p className="text-xs text-muted-foreground">{rxDateLine(rx, state)}</p>
        <div className="flex shrink-0 items-center gap-2">
          {rx.uploaded && <Button size="icon" variant="destructive" onClick={onDelete} aria-label={`Delete ${rx.id}`}><Trash2 /></Button>}
          {state === "valid" && <Button className="px-3.5" onClick={onOrder}><ShoppingCart /> Order</Button>}
        </div>
      </div>
    </article>
  );
}

export function PatientPrescriptions({ initialUpload = false, uploadMedicineIds }: { initialUpload?: boolean; uploadMedicineIds?: string[] }) {
  const d = useDashboardData();
  const { add } = useCart();
  const router = useRouter();
  const { done, show, node } = useFeedback();
  const [uploading, setUploading] = useState(initialUpload);
  const sorted = [...d.prescriptions].sort((a, b) =>
    RX_ORDER.indexOf(prescriptionState(a)) - RX_ORDER.indexOf(prescriptionState(b)) || b.issuedAt.localeCompare(a.issuedAt),
  );

  function closeUpload() {
    setUploading(false);
    // Drop ?upload=1 so a refresh does not open the form again.
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }

  /** One-click order: put every medicine of the prescription into the cart, then open the cart. */
  function orderAll(rx: Prescription) {
    let missing = 0;
    for (const item of rx.items) {
      const m = d.medicines.find((x) => x.id === item.medicineId);
      const listing = pickListing(item.medicineId, d);
      if (!m || !listing) { missing++; continue; }
      add({
        medicineId: m.id, pharmacyId: listing.pharmacy.id, brand: m.brand, generic: m.generic, strength: m.strength,
        pharmacyName: listing.pharmacy.name, unitPrice: listing.price, rx: m.rx,
      });
    }
    if (missing === rx.items.length) return show("err", "None of these medicines is available right now.");
    router.push("/cart");
  }

  async function remove(rx: Prescription) {
    if (!confirmAction(`Delete the uploaded prescription ${rx.id}?`)) return;
    await done(d.run("DELETE", `/api/prescriptions/${rx.id}`), "Prescription deleted.");
  }

  return (
    <>
      <PageHeader
        title="My prescriptions"
        actions={<Button className="h-10 px-4" onClick={() => setUploading(true)}><Upload /> Upload prescription</Button>}
      />
      <div className="space-y-4">
        {node}
        {sorted.length === 0 ? (
          <EmptyState icon={FileText}>No prescriptions yet. Upload a copy, or ask your doctor for one.</EmptyState>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {sorted.map((rx) => <PrescriptionCard key={rx.id} rx={rx} onOrder={() => orderAll(rx)} onDelete={() => remove(rx)} />)}
          </div>
        )}
      </div>

      {/* A stray click outside must not throw away a half-filled form. */}
      <Dialog open={uploading} onOpenChange={(open) => { if (!open) closeUpload(); }} disablePointerDismissal>
        <DialogContent className="dashboard-ui max-w-2xl">
          <DialogHeader><DialogTitle>Upload prescription</DialogTitle></DialogHeader>
          <DialogBody>
            <PrescriptionForm
              mode="upload"
              medicineIds={uploadMedicineIds}
              onCancel={closeUpload}
              onDone={() => { closeUpload(); show("ok", "Prescription uploaded. An admin will check it before Rx medicines unlock."); }}
            />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Pay button of one unpaid order. Demo payment: the patient types the order total, no money moves. */
function PayOrder({ order }: { order: Order }) {
  const { run } = useDashboardData();
  const report = useDecision();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const total = formatBDT(order.total);
  const fieldId = `pay-${order.id}`;

  function pay(e: FormEvent) {
    e.preventDefault();
    if (!coversTotal(Number(amount), order.total)) return setError(`Enter the exact total: ${total}.`);
    setOpen(false);
    void report(run("POST", `/api/orders/${order.id}/pay`, { amount: Number(amount) }), {
      loading: `Paying ${total} for ${order.id}…`,
      success: `${order.id} is paid. Your order will be confirmed next.`,
    });
  }

  return (
    <>
      <Button size="sm" onClick={() => { setAmount(""); setError(null); setOpen(true); }}><Wallet /> Pay {total}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Pay for {order.id}</DialogTitle></DialogHeader>
          <DialogBody>
            <form onSubmit={pay} className="space-y-4">
              <p className="flex items-baseline justify-between"><span className="text-muted-foreground">Total to pay</span> <span className="text-xl font-semibold tabular-nums">{total}</span></p>
              <div className="space-y-2">
                <Label htmlFor={fieldId}>Amount (৳)</Label>
                <Input id={fieldId} type="number" inputMode="decimal" min={0} step="any" required autoFocus className="h-10" placeholder={String(order.total)} value={amount}
                  onChange={(e) => { setAmount(e.target.value); setError(null); }} aria-invalid={Boolean(error)} />
              </div>
              {error && <Notice kind="err">{error}</Notice>}
              <p className="text-xs text-muted-foreground">Demo payment: no money moves.</p>
              <Button type="submit" className="h-10 w-full">Pay now</Button>
            </form>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PatientOrders() {
  const { orders, refills, medicines, pharmacies, run } = useDashboardData();
  const report = useDecision();
  // Refills with auto-order on: waiting for the pharmacy, or accepted and ordered on each due date.
  const standing = refills.filter((r) => r.active && r.autoOrder);

  function cancel(id: string) {
    if (!confirmAction(`Cancel order ${id}?`)) return;
    void report(run("PATCH", `/api/orders/${id}`, { status: "cancelled" }), { loading: `Cancelling ${id}…`, success: `${id} cancelled.` });
  }

  return (
    <>
      <PageHeader
        title="My orders"
        description="Pay for your orders and track each one to delivery. Payment is simulated."
        actions={<Link href="/medicines" className={buttonVariants()}><Pill /> Order medicine</Link>}
      />
      <div className="space-y-4">
        {standing.length > 0 && (
          <section>
            <SectionHeader title="Ongoing refills" icon={Repeat} count={standing.length} href="/patient/refills" linkLabel="Manage" />
            <ul className={cn(panelClass, "divide-y")}>
              {standing.map((r) => {
                const m = medicines.find((x) => x.id === r.medicineId);
                const pharmacy = pharmacies.find((p) => p.id === r.pharmacyId)?.name ?? "Pharmacy unavailable";
                return (
                  <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                    <MedicineThumb medicine={m} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{m ? `${m.brand} ${m.strength}` : "Removed medicine"} ×{r.quantity}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {pharmacy} · every {r.everyDays} days · {r.approval === "accepted" ? `next order ${r.nextDate}` : "waiting for the pharmacy to accept"}
                      </p>
                    </div>
                    <RefillBadge refill={r} className="shrink-0" />
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {standing.length > 0 && orders.length > 0 && <SectionHeader title="Orders" icon={Package} count={orders.length} />}
        {orders.length === 0 && (
          <EmptyState icon={Package} action={<Link href="/medicines" className={buttonVariants({ size: "sm" })}><Search /> Find a medicine</Link>}>
            You have not placed any orders yet.
          </EmptyState>
        )}
        {orders.map((o) => {
          const pharmacy = pharmacies.find((p) => p.id === o.pharmacyId);
          const canCancel = needsPayment(o) && ["placed", "pre-order"].includes(o.status);
          return (
            <Card key={o.id}>
              <CardContent className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{o.id}</span>
                      <StatusBadge status={o.status} />
                      {o.refillId && <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground"><Repeat className="size-3" /> Refill</span>}
                    </div>
                    <p className="text-sm text-muted-foreground">{o.createdAt} · {pharmacy?.name ?? "Pharmacy"}{pharmacy ? `, ${pharmacy.city}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1 text-right">
                    <span className="text-base font-semibold tabular-nums">{formatBDT(o.total)}</span>
                    <PaymentBadge payment={o.payment} align="end" />
                  </div>
                </div>
                <OrderTracker order={o} />
                {o.status === "pre-order" && (
                  <p className="text-xs text-muted-foreground">This pharmacy is out of stock. It will confirm once the medicine arrives.</p>
                )}
                <ul className="divide-y rounded-lg border text-sm">
                  {o.lines.map((l) => {
                    const m = medicines.find((x) => x.id === l.medicineId);
                    return (
                      <li key={l.medicineId} className="flex items-center gap-3 p-2.5">
                        <MedicineThumb medicine={m} />
                        <span className="min-w-0 flex-1">{m ? `${m.brand} ${m.strength}` : "Removed medicine"} ×{l.quantity}</span>
                        <span className="shrink-0 text-muted-foreground">{formatBDT(l.quantity * l.unitPrice)}</span>
                      </li>
                    );
                  })}
                </ul>
                {needsPayment(o) && <p className="text-xs text-muted-foreground">Waiting for your payment. The pharmacy starts once you have paid.</p>}
                {needsPayment(o) && (
                  <div className="flex flex-wrap justify-end gap-2">
                    {canCancel && <Button size="sm" variant="destructive" onClick={() => cancel(o.id)}><XCircle /> Cancel order</Button>}
                    <PayOrder order={o} />
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}

type Feedback = Pick<ReturnType<typeof useFeedback>, "done" | "show">;

/** One refill subscription: supply left, automatic ordering with the pharmacy's answer, and its actions. */
function RefillCard({ refill: r, done, show, onEdit }: { refill: Refill; onEdit: () => void } & Feedback) {
  const { medicines, pharmacies, run } = useDashboardData();
  const router = useRouter();
  // The switch's new value while it is being saved, so it moves at once.
  const [autoDraft, setAutoDraft] = useState<boolean | null>(null);
  const [ordering, setOrdering] = useState(false);

  const m = medicines.find((x) => x.id === r.medicineId);
  const name = m ? `${m.brand} ${m.strength}` : "Removed medicine";
  const pharmacy = pharmacies.find((p) => p.id === r.pharmacyId);
  const pharmacyName = pharmacy?.name ?? "the pharmacy";
  const packs = `${r.quantity} pack${r.quantity === 1 ? "" : "s"}`;
  const left = daysUntil(r.nextDate);
  const due = r.active && left <= 0;
  const autoOn = autoDraft ?? Boolean(r.autoOrder);
  const view: Refill = autoDraft === null ? r : { ...r, autoOrder: autoDraft, approval: autoDraft ? "pending" : undefined };
  const state = refillState(view);

  const hint: Record<RefillState, string> = {
    manual: "Off. You confirm each order.",
    pending: `Starts once ${pharmacyName} accepts.`,
    ongoing: `Next order ${formatDay(r.nextDate)}. You pay it in My orders.`,
    declined: `${pharmacyName} declined. Switch on to ask again.`,
    paused: "Nothing is ordered until you resume.",
  };

  async function setAuto(on: boolean) {
    setAutoDraft(on);
    await done(
      run("PATCH", `/api/refills/${r.id}`, { autoOrder: on }),
      on ? `Auto-order sent to ${pharmacyName}. It starts once the pharmacy accepts.` : "Auto-order off. We will remind you when a refill is due.",
    );
    setAutoDraft(null);
  }

  const setActive = (active: boolean) => done(run("PATCH", `/api/refills/${r.id}`, { active }), active ? "Refill resumed." : "Refill paused.");

  async function orderNow() {
    const question = due
      ? `Order ${packs} of ${name} from ${pharmacyName} now? You pay it in My orders.`
      : `This refill is not due until ${r.nextDate}. Order ${packs} of ${name} now? Your next refill moves to ${addDays(today(), r.everyDays)}.`;
    if (!confirmAction(question)) return;
    setOrdering(true);
    const res = await run("POST", `/api/refills/${r.id}/order`);
    setOrdering(false);
    if (res.ok) router.push("/patient/orders");
    else show("err", res.blocked?.length ? `Prescription needed for: ${res.blocked.join(", ")}.` : res.error);
  }

  return (
    <article className={cn(panelClass, "flex flex-col gap-5 p-5", !r.active && "bg-card/50")}>
      <div className="flex items-start gap-3">
        <MedicineThumb medicine={m} className="size-12 rounded-xl" px={48} />
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-x-2 gap-y-1 leading-snug font-semibold">{name}{m?.rx && <RxBadge rx />}</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">{packs} every {r.everyDays} days</p>
          <p className="text-xs text-muted-foreground">{pharmacy?.name ?? "Pharmacy unavailable"}</p>
        </div>
      </div>

      {r.active && (
        <MeterList
          label="Supply left before the next refill"
          rows={[{
            key: r.id,
            label: <span className="text-muted-foreground">Next refill <span className="font-medium text-foreground">{formatDay(r.nextDate)}</span></span>,
            value: Math.max(0, left),
            max: r.everyDays,
            figure: left <= 0 ? "Due now" : `${left} day${left === 1 ? "" : "s"} left`,
            tone: left <= 0 ? "danger" : left <= 7 ? "warn" : "primary",
          }]}
        />
      )}

      <div className="flex items-center justify-between gap-4 text-sm">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <label htmlFor={`auto-${r.id}`} className="cursor-pointer font-medium">Auto-order</label>
            <RefillBadge refill={view} />
          </div>
          <p id={`auto-${r.id}-hint`} className="mt-0.5 text-xs text-muted-foreground">{hint[state]}</p>
          {r.lastOrderId && (
            <Link href="/patient/orders" className="text-xs font-medium text-primary hover:underline">Last order: {r.lastOrderId}</Link>
          )}
        </div>
        <Switch
          id={`auto-${r.id}`} checked={autoOn} onCheckedChange={setAuto} disabled={!r.active || autoDraft !== null}
          aria-describedby={`auto-${r.id}-hint`}
        />
      </div>

      {r.lastError && <Notice kind="err">Automatic order on {r.lastRunAt} failed: {r.lastError} We will try again tomorrow.</Notice>}

      <div className="mt-auto flex items-center justify-between gap-3 border-t pt-4">
        <div className="-ml-2 flex items-center gap-1">
          <Button size="icon" variant="ghost" onClick={onEdit} aria-label={`Edit ${name}`} title="Edit"><Pencil /></Button>
          {r.active && <Button size="icon" variant="ghost" onClick={() => setActive(false)} aria-label={`Pause ${name}`} title="Pause"><Pause /></Button>}
          <Button
            size="icon" variant="ghost" className="text-destructive hover:text-destructive" aria-label={`Unsubscribe from ${name}`} title="Unsubscribe"
            onClick={() => confirmAction(`Unsubscribe from the ${name} refill?`) && done(run("DELETE", `/api/refills/${r.id}`), "Unsubscribed.")}
          >
            <Trash2 />
          </Button>
        </div>
        {r.active ? (
          <Button className="px-3.5" variant={due ? "default" : "outline"} onClick={orderNow} disabled={!pharmacy || ordering}>
            <ShoppingCart /> {due ? "Order now" : "Order early"}
          </Button>
        ) : (
          <Button className="px-3.5" onClick={() => setActive(true)}><Play /> Resume</Button>
        )}
      </div>
    </article>
  );
}

/** Pop-up form: subscribe to a new refill, or change how much and how often of an existing one. */
function RefillForm({ refill, onSaved, onCancel }: { refill: Refill | null; onSaved: (text: string) => void; onCancel: () => void }) {
  const { medicines, pharmacies, stock, me, run } = useDashboardData();
  const [medicineId, setMedicineId] = useState(refill?.medicineId ?? "");
  const [pharmacyId, setPharmacyId] = useState(refill?.pharmacyId ?? "");
  const [quantity, setQuantity] = useState(String(refill?.quantity ?? 1));
  const [everyDays, setEveryDays] = useState(String(refill?.everyDays ?? 30));
  const [autoOrder, setAutoOrder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const medicine = medicines.find((m) => m.id === medicineId);
  // Pharmacies that list the chosen medicine, own city first.
  const options = pharmacies
    .filter((p) => stock.some((s) => s.pharmacyId === p.id && s.medicineId === medicineId))
    .sort((a, b) => Number(b.city === me.city) - Number(a.city === me.city));

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!medicineId || !pharmacyId) return setError("Choose a medicine and a pharmacy.");
    if (!(Number(quantity) >= 1) || !(Number(everyDays) >= 1)) return setError("Packs and days must be at least 1.");
    setError(null);
    setBusy(true);
    const amount = { quantity: Number(quantity), everyDays: Number(everyDays) };
    const r = refill
      ? await run("PATCH", `/api/refills/${refill.id}`, amount)
      : await run("POST", "/api/refills", { medicineId, pharmacyId, ...amount, autoOrder });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onSaved(
      refill ? "Refill updated."
        : autoOrder ? "Subscribed. Auto-order was sent to the pharmacy and starts once it accepts."
        : "Subscribed. We will remind you when a refill is due.",
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {refill ? (
        <p className="flex items-center gap-3 font-medium">
          <MedicineThumb medicine={medicine} className="size-10" /> {medicine ? `${medicine.brand} ${medicine.strength}` : "Removed medicine"}
        </p>
      ) : (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="rf-med">Medicine</Label>
            <div className="flex items-center gap-2">
              <MedicineThumb medicine={medicine} className="size-10" />
              <select id="rf-med" className={selectClass} value={medicineId} onChange={(e) => { setMedicineId(e.target.value); setPharmacyId(""); }}>
                <option value="">Select medicine…</option>
                {medicines.map((m) => <option key={m.id} value={m.id}>{m.brand} {m.strength} - {m.generic}{m.rx ? " (Rx)" : ""}</option>)}
              </select>
            </div>
            {medicine?.rx && <p className="text-xs text-muted-foreground">Needs a valid prescription for each order.</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rf-ph">Pharmacy</Label>
            <select id="rf-ph" className={selectClass} value={pharmacyId} onChange={(e) => setPharmacyId(e.target.value)} disabled={!medicineId}>
              <option value="">{medicineId ? (options.length ? "Select pharmacy…" : "No pharmacy lists this medicine") : "Choose a medicine first"}</option>
              {options.map((p) => <option key={p.id} value={p.id}>{p.name} - {p.city}</option>)}
            </select>
          </div>
        </>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label htmlFor="rf-qty">Packs</Label><Input id="rf-qty" type="number" min={1} className="h-10" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="rf-days">Every (days)</Label><Input id="rf-days" type="number" min={1} max={365} className="h-10" value={everyDays} onChange={(e) => setEveryDays(e.target.value)} /></div>
      </div>
      {!refill && (
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div className="min-w-0">
            <label htmlFor="rf-auto" className="cursor-pointer font-medium">Auto-order</label>
            <p id="rf-auto-hint" className="text-xs text-muted-foreground">Starts once the pharmacy accepts. You pay each order in My orders.</p>
          </div>
          <Switch id="rf-auto" checked={autoOrder} onCheckedChange={setAutoOrder} aria-describedby="rf-auto-hint" />
        </div>
      )}
      {error && <Notice kind="err">{error}</Notice>}
      <div className="flex gap-2 pt-1">
        <Button type="submit" className="h-10 px-4" disabled={busy}>{busy ? "Saving…" : refill ? "Save changes" : "Subscribe"}</Button>
        <Button type="button" variant="outline" className="h-10 px-4" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function PatientRefills() {
  const { refills } = useDashboardData();
  const { done, show, node } = useFeedback();
  const [open, setOpen] = useState(false);
  // Stays set while the pop-up closes, so its title does not change on the way out.
  const [editing, setEditing] = useState<Refill | null>(null);
  // Active refills first, the soonest on top.
  const sorted = [...refills].sort((a, b) => Number(b.active) - Number(a.active) || a.nextDate.localeCompare(b.nextDate));

  function openForm(refill: Refill | null) {
    setEditing(refill);
    setOpen(true);
  }

  return (
    <>
      <PageHeader
        title="Refills"
        actions={<Button className="h-10 px-4" onClick={() => openForm(null)}><Plus /> New refill</Button>}
      />
      <div className="space-y-4">
        {node}
        {sorted.length === 0 ? (
          <EmptyState icon={Repeat}>No refills yet. Add one so you never run out.</EmptyState>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {sorted.map((r) => <RefillCard key={r.id} refill={r} done={done} show={show} onEdit={() => openForm(r)} />)}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen} disablePointerDismissal>
        <DialogContent className="dashboard-ui max-w-md">
          <DialogHeader><DialogTitle>{editing ? "Edit refill" : "New refill"}</DialogTitle></DialogHeader>
          <DialogBody>
            <RefillForm refill={editing} onCancel={() => setOpen(false)} onSaved={(text) => { setOpen(false); show("ok", text); }} />
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}
