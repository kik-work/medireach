"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, DoorOpen, FileText, Package, Pause, Pill, Play, Plus, Repeat, Search, ShoppingCart, Sparkles, Stethoscope, Trash2, Truck, Upload, XCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { RxBadge, StatusBadge } from "@/components/shared/status-badge";
import { useCart } from "@/components/cart/cart-provider";
import { Avatar, ModeLabel } from "@/components/consult/parts";
import { MedicineThumb } from "@/components/medicine/medicine-thumb";
import { useDashboardData, type DashboardData } from "@/components/dashboard/data-provider";
import {
  Callout, confirmAction, EmptyState, MeterList, Notice, OrderTracker, panelClass, PaymentBadge, PrescriptionList, PrescriptionSummary, RecentOrders, RefillBadge, SectionHeader, selectClass,
  useFeedback,
} from "@/components/dashboard/shared";
import { PrescriptionForm } from "@/components/dashboard/prescription-form";
import { bannerButton, Welcome } from "@/components/dashboard/welcome";
import { formatBDT } from "@/lib/constants";
import { formatDay, isLive } from "@/lib/consult";
import { doctorImage } from "@/lib/images";
import { addDays, isPrescriptionValid, prescriptionState, refillState, today, type PrescriptionState, type RefillState } from "@/lib/rules";
import { cn } from "@/lib/utils";
import type { Prescription, Refill } from "@/lib/types";

const ORDER_LABEL: Record<PrescriptionState, string> = {
  valid: "Order in one click",
  expired: "Expired",
  pending: "Waiting for review",
  rejected: "Rejected",
};

const IN_PROGRESS = ["placed", "confirmed", "packed", "pre-order"];

const actions = [
  { href: "/patient/doctors", label: "Find a doctor", text: "Describe your problem, then book a video or chat visit.", icon: Stethoscope },
  { href: "/medicines", label: "Find a medicine", text: "Search by brand, generic or condition and see who stocks it.", icon: Search },
  { href: "/medicines?rare=1", label: "Rare medicines", text: "Hard-to-find medicines listed nationwide.", icon: Sparkles },
  { href: "/patient/prescriptions#upload", label: "Upload prescription", text: "Add a paper prescription to unlock Rx-only medicines.", icon: Upload },
  { href: "/cart", label: "My cart", text: "Review items and AI cautions, then order.", icon: ShoppingCart },
];

const byWhen = (a: { date: string; time: string }, b: { date: string; time: string }) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);

/** Whole days from today to an ISO date (negative when it is in the past). */
const daysUntil = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000);

export function PatientOverview() {
  const { prescriptions, orders, refills, medicines, appointments, users, doctorProfiles } = useDashboardData();
  const upcoming = appointments.filter(isLive).sort(byWhen);
  const nextVisit = upcoming[0];
  const active = prescriptions.filter(isPrescriptionValid);
  const activeRefills = refills.filter((r) => r.active);
  const dueSoon = activeRefills.filter((r) => r.nextDate <= addDays(today(), 7));
  const inProgress = orders.filter((o) => IN_PROGRESS.includes(o.status));
  const brand = (id: string) => medicines.find((m) => m.id === id)?.brand ?? "Removed medicine";

  return (
    <div className="space-y-6">
      <Welcome
        blurb="Book a doctor, keep your prescriptions in one place and track every medicine order."
        actions={
          <>
            <Link href="/patient/doctors" className={bannerButton.solid}><Stethoscope /> Find a doctor</Link>
            <Link href="/medicines" className={bannerButton.ghost}><Search /> Find a medicine</Link>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Upcoming visits" value={upcoming.length} icon={CalendarCheck} tone="sky" href="/patient/appointments" hint={nextVisit ? `Next: ${formatDay(nextVisit.date)}` : "None booked"} />
        <StatCard label="Active prescriptions" value={active.length} icon={FileText} href="/patient/prescriptions" hint={`${prescriptions.length} in total`} />
        <StatCard label="Orders in progress" value={inProgress.length} icon={Truck} tone="amber" href="/patient/orders" hint={`${orders.length} order${orders.length === 1 ? "" : "s"} in total`} />
        <StatCard label="Active refills" value={activeRefills.length} icon={Repeat} tone="violet" href="/patient/refills" hint={dueSoon.length ? `${dueSoon.length} due this week` : "Nothing due this week"} />
      </div>

      {dueSoon.length > 0 && (
        <Callout tone="warn" icon={Repeat} title="Refill due soon" action={<Link href="/patient/refills" className={buttonVariants({ size: "sm" })}>Manage refills</Link>}>
          {dueSoon.map((r) => brand(r.medicineId)).join(", ")}
        </Callout>
      )}

      <nav aria-label="Quick actions" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        {actions.map(({ href, label, text, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex items-center gap-3 rounded-xl bg-card p-3 ring-1 ring-foreground/10 transition hover:-translate-y-0.5 hover:shadow-md hover:ring-primary/40 max-sm:last:col-span-2 sm:flex-col sm:items-start sm:p-4"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-primary-foreground"><Icon className="size-4" /></span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold leading-tight">{label}</span>
              <span className="mt-1 hidden text-xs text-muted-foreground sm:block">{text}</span>
            </span>
          </Link>
        ))}
      </nav>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <section>
            <SectionHeader title="Next consultation" icon={CalendarCheck} href="/patient/appointments" linkLabel="All visits" />
            {nextVisit ? (
              <div className={cn(panelClass, "p-4 sm:p-5")}>
                <div className="flex items-center gap-3 sm:gap-4">
                  <Avatar name={users.find((u) => u.id === nextVisit.doctorId)?.name ?? "Doctor"} src={doctorImage(nextVisit.doctorId, 160)} className="size-12" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{users.find((u) => u.id === nextVisit.doctorId)?.name ?? "Your doctor"}</p>
                    <p className="truncate text-sm text-muted-foreground">{doctorProfiles.find((p) => p.doctorId === nextVisit.doctorId)?.specialty ?? "Doctor"}</p>
                  </div>
                  <StatusBadge status={nextVisit.status} />
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-muted/60 p-3 text-sm">
                  <div><dt className="text-xs text-muted-foreground">Date</dt><dd className="font-medium">{formatDay(nextVisit.date)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Time</dt><dd className="font-medium">{nextVisit.time}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Type</dt><dd className="font-medium"><ModeLabel mode={nextVisit.mode} /></dd></div>
                </dl>
                <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">Reason: {nextVisit.reason}</p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Link href={`/patient/appointments/${nextVisit.id}`} className={buttonVariants()}><DoorOpen /> Open consultation</Link>
                  {upcoming.length > 1 && <span className="text-xs text-muted-foreground">+{upcoming.length - 1} more upcoming</span>}
                </div>
              </div>
            ) : (
              <EmptyState icon={Stethoscope} action={<Link href="/patient/doctors" className={buttonVariants({ size: "sm" })}>Find a doctor</Link>}>
                No consultation booked. Describe your problem and we suggest the right kind of doctor.
              </EmptyState>
            )}
          </section>

          <section>
            <SectionHeader title="Recent orders" icon={Package} href="/patient/orders" />
            <RecentOrders orders={orders.slice(0, 5)} show={{ pharmacy: true }} empty="No orders yet. Find a medicine and add it to your cart." />
          </section>
        </div>

        <div className="min-w-0 space-y-6">
          <section>
            <SectionHeader title="Latest prescription" icon={FileText} href="/patient/prescriptions" />
            {prescriptions[0] ? (
              <PrescriptionSummary rx={prescriptions[0]} party="patient" />
            ) : (
              <EmptyState icon={FileText}>No prescriptions yet. Upload a copy or ask your doctor to issue one.</EmptyState>
            )}
          </section>

          <section>
            <SectionHeader title="Refill supply" icon={Repeat} href="/patient/refills" linkLabel="Manage" />
            {activeRefills.length === 0 ? (
              <EmptyState icon={Repeat} action={<Link href="/patient/refills" className={buttonVariants({ size: "sm", variant: "outline" })}><Plus /> Add a refill</Link>}>
                Subscribe to a chronic medicine so you never run out.
              </EmptyState>
            ) : (
              <div className={cn(panelClass, "p-4")}>
                <MeterList
                  label="Days of supply left before each refill"
                  rows={[...activeRefills].sort((a, b) => a.nextDate.localeCompare(b.nextDate)).slice(0, 5).map((r) => {
                    const left = daysUntil(r.nextDate);
                    return {
                      key: r.id,
                      label: (
                        <span className="flex min-w-0 items-center gap-2">
                          <MedicineThumb medicine={medicines.find((m) => m.id === r.medicineId)} className="size-6 rounded-md" px={24} />
                          <span className="truncate">{brand(r.medicineId)}</span>
                        </span>
                      ),
                      value: Math.max(0, left),
                      max: r.everyDays,
                      figure: left <= 0 ? "Due now" : `${left} day${left === 1 ? "" : "s"} left`,
                      tone: left <= 0 ? "danger" : left <= 7 ? "warn" : "primary",
                    };
                  })}
                />
              </div>
            )}
          </section>
        </div>
      </div>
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

export function PatientPrescriptions() {
  const d = useDashboardData();
  const { add } = useCart();
  const router = useRouter();
  const { done, show, node } = useFeedback();
  // Remount the upload form after a successful save so it clears.
  const [formKey, setFormKey] = useState(0);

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
        description="Prescriptions from verified doctors and copies you upload. Rx-only medicines in your cart are checked against these."
        actions={<a href="#upload" className={cn(buttonVariants(), "xl:hidden")}><Upload /> Upload a copy</a>}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="min-w-0 space-y-4">
          {node}
          {d.prescriptions.length === 0 ? (
            <EmptyState icon={FileText}>No prescriptions yet. Ask your doctor to issue one, or upload a copy.</EmptyState>
          ) : (
            <PrescriptionList
              items={d.prescriptions}
              party="patient"
              actions={(rx) => (
                <>
                  {rx.uploaded && <Button size="sm" variant="destructive" onClick={() => remove(rx)}><Trash2 /> Delete</Button>}
                  <Button size="sm" disabled={!isPrescriptionValid(rx)} onClick={() => orderAll(rx)}>
                    <ShoppingCart /> {ORDER_LABEL[prescriptionState(rx)]}
                  </Button>
                </>
              )}
            />
          )}
        </div>
        <Card id="upload" className="h-fit scroll-mt-20">
          <CardHeader><CardTitle className="flex items-center gap-2"><Upload className="size-4 text-primary" /> Upload a prescription</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <PrescriptionForm
              key={formKey}
              mode="upload"
              onDone={() => { show("ok", "Prescription uploaded. An admin will check it before Rx medicines unlock."); setFormKey((k) => k + 1); }}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}

export function PatientOrders() {
  const { orders, refills, medicines, pharmacies, run } = useDashboardData();
  const { done, node } = useFeedback();
  // Refills with auto-order on: waiting for the pharmacy, or accepted and ordered on each due date.
  const standing = refills.filter((r) => r.active && r.autoOrder);

  async function cancel(id: string) {
    if (!confirmAction(`Cancel order ${id}?`)) return;
    await done(run("PATCH", `/api/orders/${id}`, { status: "cancelled" }), `Order ${id} cancelled.`);
  }

  return (
    <>
      <PageHeader
        title="My orders"
        description="Track every order from placement to delivery. Payment is simulated: cash on delivery, bKash or card."
        actions={<Link href="/medicines" className={buttonVariants()}><Pill /> Order medicine</Link>}
      />
      <div className="space-y-4">
        {node}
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
                <OrderTracker status={o.status} />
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
                {["placed", "pre-order"].includes(o.status) && (
                  <div className="flex justify-end">
                    <Button size="sm" variant="destructive" onClick={() => cancel(o.id)}><XCircle /> Cancel order</Button>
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

/** One refill subscription: supply left, automatic ordering with the pharmacy's answer, and quick edits. */
function RefillCard({ refill: r, done, show }: { refill: Refill } & Feedback) {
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
  const since = r.approvalAt ? ` on ${r.approvalAt}` : "";

  const hint: Record<RefillState, string> = {
    manual: `Off. We remind you when it is due and you confirm each order. Turn it on to send ${pharmacyName} a standing order; it has to accept first.`,
    pending: `Sent to ${pharmacyName}. Nothing is ordered automatically until it accepts.`,
    ongoing: `Accepted by ${pharmacyName}${since}. On ${r.nextDate} the order is placed (cash on delivery), then the pharmacy confirms and delivers it.`,
    declined: `${pharmacyName} declined automatic orders${since}. You can still order each refill yourself, or switch this on to ask again.`,
    paused: "Paused. Nothing is ordered until you resume.",
  };

  const patch = (body: Partial<Pick<Refill, "quantity" | "everyDays" | "active">>, text: string) => done(run("PATCH", `/api/refills/${r.id}`, body), text);

  async function setAuto(on: boolean) {
    setAutoDraft(on);
    await done(
      run("PATCH", `/api/refills/${r.id}`, { autoOrder: on }),
      on ? `Auto-order sent to ${pharmacyName}. It starts once the pharmacy accepts.` : "Auto-order off. We will remind you when a refill is due.",
    );
    setAutoDraft(null);
  }

  async function orderNow() {
    const question = due
      ? `Order ${packs} of ${name} from ${pharmacyName} now? Cash on delivery.`
      : `This refill is not due until ${r.nextDate}. Order ${packs} of ${name} now? Your next refill moves to ${addDays(today(), r.everyDays)}.`;
    if (!confirmAction(question)) return;
    setOrdering(true);
    const res = await run("POST", `/api/refills/${r.id}/order`);
    setOrdering(false);
    if (res.ok) router.push("/patient/orders");
    else show("err", res.blocked?.length ? `Prescription needed for: ${res.blocked.join(", ")}.` : res.error);
  }

  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-start gap-3">
          <MedicineThumb medicine={m} className="size-12 rounded-xl" px={48} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-semibold">{name}</span>
              {m?.rx && <RxBadge rx />}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {[m?.generic, `${packs} every ${r.everyDays} days`, pharmacy?.name ?? "Pharmacy unavailable"].filter(Boolean).join(" · ")}
            </p>
          </div>
          <RefillBadge refill={view} className="shrink-0" />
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

        <div className={cn("flex items-start gap-3 rounded-lg border p-3", state === "ongoing" ? "border-emerald-300/70 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30" : "bg-muted/30")}>
          <Switch
            id={`auto-${r.id}`} checked={autoOn} onCheckedChange={setAuto} disabled={!r.active || autoDraft !== null}
            aria-describedby={`auto-${r.id}-hint`} className="mt-0.5"
          />
          <div className="min-w-0 text-sm">
            <label htmlFor={`auto-${r.id}`} className="cursor-pointer font-medium">Order automatically on the due date</label>
            <p id={`auto-${r.id}-hint`} className="mt-0.5 text-xs text-muted-foreground">{hint[state]}</p>
            {r.lastOrderId && (
              <Link href="/patient/orders" className="mt-1 inline-block text-xs font-medium text-primary hover:underline">Last automatic order: {r.lastOrderId}</Link>
            )}
          </div>
        </div>

        {r.lastError && <Notice kind="err">Automatic order on {r.lastRunAt} failed: {r.lastError} We will try again tomorrow.</Notice>}

        <div className="flex flex-wrap items-end justify-between gap-3 border-t pt-4">
          <div className="flex items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor={`qty-${r.id}`} className="text-xs text-muted-foreground">Packs</Label>
              <Input
                id={`qty-${r.id}`} key={`q${r.quantity}`} type="number" min={1} defaultValue={r.quantity} className="h-8 w-20"
                onBlur={(e) => Number(e.target.value) !== r.quantity && patch({ quantity: Number(e.target.value) }, "Refill updated.")}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`days-${r.id}`} className="text-xs text-muted-foreground">Every (days)</Label>
              <Input
                id={`days-${r.id}`} key={`d${r.everyDays}`} type="number" min={1} defaultValue={r.everyDays} className="h-8 w-20"
                onBlur={(e) => Number(e.target.value) !== r.everyDays && patch({ everyDays: Number(e.target.value) }, "Refill updated.")}
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={due ? "default" : "outline"} onClick={orderNow} disabled={!pharmacy || ordering}>
              <ShoppingCart /> {due ? "Order now" : "Order early"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => patch({ active: !r.active }, r.active ? "Refill paused." : "Refill resumed.")}>
              {r.active ? <><Pause /> Pause</> : <><Play /> Resume</>}
            </Button>
            <Button
              size="sm" variant="destructive" aria-label={`Unsubscribe from ${name}`}
              onClick={() => confirmAction(`Unsubscribe from the ${name} refill?`) && done(run("DELETE", `/api/refills/${r.id}`), "Unsubscribed.")}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function PatientRefills() {
  const { refills, medicines, pharmacies, stock, me, run } = useDashboardData();
  const { done, show, node } = useFeedback();
  const [medicineId, setMedicineId] = useState("");
  const [pharmacyId, setPharmacyId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [everyDays, setEveryDays] = useState("30");
  const [autoOrder, setAutoOrder] = useState(false);
  const [busy, setBusy] = useState(false);

  const med = (id: string) => medicines.find((m) => m.id === id);
  // Pharmacies that list the chosen medicine, own city first.
  const options = pharmacies
    .filter((p) => stock.some((s) => s.pharmacyId === p.id && s.medicineId === medicineId))
    .sort((a, b) => Number(b.city === me.city) - Number(a.city === me.city));

  async function subscribe(e: React.FormEvent) {
    e.preventDefault();
    if (!medicineId || !pharmacyId) return show("err", "Choose a medicine and a pharmacy.");
    setBusy(true);
    const r = await done(
      run("POST", "/api/refills", { medicineId, pharmacyId, quantity: Number(quantity), everyDays: Number(everyDays), autoOrder }),
      autoOrder ? "Subscribed. Auto-order was sent to the pharmacy and starts once it accepts." : "Subscribed. We will remind you when a refill is due.",
    );
    setBusy(false);
    if (r.ok) { setMedicineId(""); setPharmacyId(""); setQuantity("1"); setEveryDays("30"); setAutoOrder(false); }
  }

  return (
    <>
      <PageHeader
        title="Chronic-medicine refills"
        description="Subscribe to a regular refill so you never run out. Order each one yourself, or switch on auto-order and let the pharmacy take it from there."
        actions={<a href="#new-refill" className={cn(buttonVariants(), "xl:hidden")}><Plus /> New refill</a>}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4">
          {node}
          {refills.length === 0 && <EmptyState icon={Repeat}>No refill subscriptions yet. Add your first one with the New refill form.</EmptyState>}
          {refills.map((r) => <RefillCard key={r.id} refill={r} done={done} show={show} />)}
        </div>

        <Card id="new-refill" className="h-fit scroll-mt-20 xl:sticky xl:top-24">
          <CardHeader><CardTitle className="flex items-center gap-2"><Repeat className="size-4 text-primary" /> New refill</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={subscribe} className="space-y-3" noValidate>
              <div className="space-y-1.5">
                <Label htmlFor="rf-med">Medicine</Label>
                <div className="flex items-center gap-2">
                  <MedicineThumb medicine={med(medicineId)} className="size-10" />
                  <select id="rf-med" className={selectClass} value={medicineId} onChange={(e) => { setMedicineId(e.target.value); setPharmacyId(""); }}>
                    <option value="">Select medicine…</option>
                    {medicines.map((m) => <option key={m.id} value={m.id}>{m.brand} {m.strength} - {m.generic}{m.rx ? " (Rx)" : ""}</option>)}
                  </select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rf-ph">Pharmacy</Label>
                <select id="rf-ph" className={selectClass} value={pharmacyId} onChange={(e) => setPharmacyId(e.target.value)} disabled={!medicineId}>
                  <option value="">{medicineId ? (options.length ? "Select pharmacy…" : "No pharmacy lists this medicine") : "Choose a medicine first"}</option>
                  {options.map((p) => <option key={p.id} value={p.id}>{p.name} - {p.city}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label htmlFor="rf-qty">Packs</Label><Input id="rf-qty" type="number" min={1} className="h-10" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></div>
                <div className="space-y-1.5"><Label htmlFor="rf-days">Every (days)</Label><Input id="rf-days" type="number" min={1} className="h-10" value={everyDays} onChange={(e) => setEveryDays(e.target.value)} /></div>
              </div>
              <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
                <Switch id="rf-auto" checked={autoOrder} onCheckedChange={setAutoOrder} aria-describedby="rf-auto-hint" className="mt-0.5" />
                <div className="min-w-0 text-sm">
                  <label htmlFor="rf-auto" className="cursor-pointer font-medium">Order automatically</label>
                  <p id="rf-auto-hint" className="mt-0.5 text-xs text-muted-foreground">Placed on each due date, cash on delivery, once the pharmacy accepts.</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Rx-only medicines still need a valid prescription each time you order.</p>
              <Button type="submit" className="h-10 w-full" disabled={busy}>Subscribe</Button>
            </form>
          </CardContent>
        </Card>
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Automatic orders start only after the pharmacy accepts them, and the pharmacy still confirms each order. Rx-only medicines are never ordered without a valid prescription.</p>
    </>
  );
}
