"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { AlertCircle, AlertTriangle, ArrowRight, CheckCircle2, Clock, Inbox, Info, Package, Paperclip, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/shared/status-badge";
import { MedicineThumb, MedicineThumbStack } from "@/components/medicine/medicine-thumb";
import { useDashboardData } from "@/components/dashboard/data-provider";
import { useDecision } from "@/components/dashboard/decision-dialog";
import type { ApiResult } from "@/lib/api";
import { formatBDT, PAYMENT_LABEL } from "@/lib/constants";
import { needsPayment, NEXT_STATUS, prescriptionState, refillState, type PrescriptionState, type RefillState } from "@/lib/rules";
import { cn } from "@/lib/utils";
import type { Order, OrderStatus, Payment, Prescription, Refill } from "@/lib/types";

export const selectClass = "h-10 w-full rounded-lg border border-input bg-background px-2.5 text-sm";

/** Plain surface used for lists and panels that do not need the Card padding. */
export const panelClass = "overflow-hidden rounded-xl bg-card text-card-foreground ring-1 ring-foreground/10";

export function EmptyState({ children, icon: Icon = Inbox, action }: { children: ReactNode; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card/60 px-6 py-10 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon className="size-5" /></span>
      <div className="max-w-md text-sm text-muted-foreground">{children}</div>
      {action}
    </div>
  );
}

export function Notice({ kind, children }: { kind: "ok" | "err"; children: ReactNode }) {
  const Icon = kind === "ok" ? CheckCircle2 : AlertCircle;
  return (
    <p
      role={kind === "err" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-lg border px-3 py-2 text-sm",
        kind === "ok"
          ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
          : "border-destructive/30 bg-destructive/10 text-destructive",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" /> <span>{children}</span>
    </p>
  );
}

const CALLOUT = {
  info: { box: "border-primary/25 bg-primary/5", icon: "bg-primary/10 text-primary", Icon: Info },
  warn: {
    box: "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100",
    icon: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
    Icon: Clock,
  },
  danger: { box: "border-destructive/30 bg-destructive/5", icon: "bg-destructive/10 text-destructive", Icon: AlertTriangle },
} as const;

/** A highlighted line that asks for attention, with an optional button on the right (below on phones). */
export function Callout({
  tone = "info", icon, title, children, action,
}: { tone?: keyof typeof CALLOUT; icon?: LucideIcon; title?: ReactNode; children?: ReactNode; action?: ReactNode }) {
  const t = CALLOUT[tone];
  const Icon = icon ?? t.Icon;
  return (
    <div className={cn("flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:p-4", t.box)}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", t.icon)}><Icon className="size-4" /></span>
        <div className="min-w-0 self-center text-sm">
          {title && <p className="font-semibold">{title}</p>}
          {children && <div className={cn(title && "mt-0.5 opacity-85")}>{children}</div>}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2 pl-12 sm:pl-0">{action}</div>}
    </div>
  );
}

/** Heading above a block of a dashboard, with an optional count and "View all" link. */
export function SectionHeader({
  title, icon: Icon, count, href, linkLabel = "View all",
}: { title: string; icon?: LucideIcon; count?: number; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="flex min-w-0 items-center gap-2 text-lg font-bold tracking-tight">
        {Icon && <Icon className="size-4 shrink-0 text-primary" />}
        <span className="truncate">{title}</span>
        {count !== undefined && <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">{count}</span>}
      </h2>
      {href && (
        <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline">
          {linkLabel} <ArrowRight className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

/** Search box with an icon. Full width on phones, capped on wider screens. */
export function SearchField({
  value, onChange, placeholder, label, className,
}: { value: string; onChange: (value: string) => void; placeholder: string; label: string; className?: string }) {
  return (
    <div className={cn("relative w-full sm:max-w-sm", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input type="search" className="h-10 bg-background pl-9" placeholder={placeholder} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
  icon?: LucideIcon;
}

/** Segmented filter. Scrolls sideways on phones instead of wrapping onto several lines. */
export function FilterTabs<K extends string>({ items, value, onChange, label }: { items: TabItem<K>[]; value: K; onChange: (key: K) => void; label: string }) {
  return (
    <div className="scrollbar-none -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div className="inline-flex min-w-max gap-1 rounded-xl bg-foreground/[0.06] p-1" role="tablist" aria-label={label}>
        {items.map(({ key, label: text, count, icon: Icon }) => {
          const active = value === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(key)}
              className={cn(
                "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition",
                active ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {Icon && <Icon className="size-4" />}
              {text}
              {count !== undefined && (
                <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active ? "bg-primary/10 text-primary" : "bg-background/70")}>{count}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const METER = {
  primary: { track: "bg-primary/15", fill: "bg-primary" },
  warn: { track: "bg-amber-500/20", fill: "bg-amber-500" },
  danger: { track: "bg-red-500/15", fill: "bg-red-500" },
} as const;

export interface MeterRow {
  key: string;
  label: ReactNode;
  value: number;
  max: number;
  /** The number printed at the end of the row, so the bar never carries the value alone. */
  figure: string;
  tone?: keyof typeof METER;
}

/** A name, a bar and a figure per row. The track is a lighter step of the fill colour. */
export function MeterList({ rows, label }: { rows: MeterRow[]; label: string }) {
  return (
    <ul className="space-y-3.5" aria-label={label}>
      {rows.map((r) => {
        const pct = r.max > 0 ? Math.min(100, Math.max(0, (r.value / r.max) * 100)) : 0;
        const tone = METER[r.tone ?? "primary"];
        return (
          <li key={r.key} className="text-sm">
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">{r.label}</span>
              <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">{r.figure}</span>
            </div>
            <div className={cn("h-2 overflow-hidden rounded-full", tone.track)} aria-hidden>
              {pct > 0 && <div className={cn("h-full rounded-full", tone.fill)} style={{ width: `${pct}%` }} />}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Surface for a data table. Below 768px the table's rows become cards (see .table-stack in globals.css),
 * so the surface itself steps back and lets those cards show.
 */
export function TableCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl bg-card text-card-foreground ring-1 ring-foreground/10 md:px-4 md:py-2 max-md:bg-transparent max-md:ring-0", className)}>
      {children}
    </div>
  );
}

/** Success / error message for a form or table. `done` awaits an API call and reports its result. */
export function useFeedback() {
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = useCallback((kind: "ok" | "err", text: string) => {
    clearTimeout(timer.current);
    setMsg({ kind, text });
    if (kind === "ok") timer.current = setTimeout(() => setMsg(null), 4000);
  }, []);

  const done = useCallback(
    async <T,>(call: Promise<ApiResult<T>>, okText: string) => {
      const r = await call;
      if (r.ok) show("ok", okText);
      else show("err", r.error);
      return r;
    },
    [show],
  );

  return { done, show, clear: () => setMsg(null), node: msg ? <Notice kind={msg.kind}>{msg.text}</Notice> : null };
}

export const RX_STATE: Record<PrescriptionState, { label: string; variant: "default" | "outline" | "secondary" | "destructive" }> = {
  valid: { label: "Valid", variant: "default" },
  expired: { label: "Expired", variant: "outline" },
  pending: { label: "Waiting for admin review", variant: "secondary" },
  rejected: { label: "Rejected", variant: "destructive" },
  suspended: { label: "Suspended", variant: "destructive" },
};

/** Link to the stored photo/PDF of an uploaded prescription (the server checks who may open it). */
export function RxFileLink({ rx }: { rx: Prescription }) {
  if (!rx.fileName) return null;
  if (!rx.fileType) return <p className="flex items-center gap-1.5 text-muted-foreground"><Paperclip className="size-3.5" /> {rx.fileName}</p>;
  return (
    <a href={`/api/prescriptions/${rx.id}/file`} target="_blank" rel="noopener noreferrer" title={rx.fileName} className="flex w-fit max-w-full items-center gap-1.5 text-primary hover:underline">
      <Paperclip className="size-3.5 shrink-0" /> <span className="truncate">{rx.fileName}</span>
    </a>
  );
}

export function PrescriptionList({
  items,
  party,
  actions,
}: {
  items: Prescription[];
  party: "doctor" | "patient";
  actions?: (rx: Prescription) => ReactNode;
}) {
  const { medicines, users } = useDashboardData();
  const medicine = (id: string) => medicines.find((m) => m.id === id);
  const userName = (id: string) => users.find((u) => u.id === id)?.name ?? "Unknown";

  return (
    <div className="space-y-4">
      {items.map((rx) => {
        const state = RX_STATE[prescriptionState(rx)];
        const who = party === "doctor"
          ? `Patient: ${userName(rx.patientId)}`
          : rx.uploaded ? `Uploaded by you${rx.doctorName ? ` · ${rx.doctorName}` : ""}` : `By ${userName(rx.doctorId)}`;
        return (
          <Card key={rx.id}>
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-semibold">{rx.id}</CardTitle>
                <Badge variant={state.variant}>{state.label}</Badge>
                {rx.uploaded && <Badge variant="secondary">Uploaded copy</Badge>}
              </div>
              <p className="text-xs text-muted-foreground">{who} · {rx.issuedAt} → {rx.validUntil}</p>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-muted-foreground"><span className="font-medium text-foreground">Diagnosis:</span> {rx.diagnosis || "-"}</p>
              <RxFileLink rx={rx} />
              {rx.review?.status === "rejected" && rx.review.note && (
                <Notice kind="err">Rejected by the admin: {rx.review.note}. Delete it and upload a clearer copy.</Notice>
              )}
              {rx.review?.status === "suspended" && rx.review.note && <Notice kind="err">Suspended by the admin: {rx.review.note}</Notice>}
              <ul className="divide-y rounded-lg border bg-muted/20">
                {rx.items.map((i) => {
                  const m = medicine(i.medicineId);
                  return (
                    <li key={i.medicineId} className="flex items-center gap-3 p-2.5">
                      <MedicineThumb medicine={m} />
                      <span className="flex min-w-0 flex-1 flex-wrap justify-between gap-x-4 gap-y-1">
                        <span className="font-medium">{m ? `${m.brand} ${m.strength}` : "Removed medicine"} {m && <span className="font-normal text-muted-foreground">({m.generic})</span>}</span>
                        <span className="text-muted-foreground">{i.dose} · {i.days} days</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {actions && <div className="flex flex-wrap justify-end gap-2">{actions(rx)}</div>}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

/** One prescription in a few lines, for overview pages. */
export function PrescriptionSummary({ rx, party }: { rx: Prescription; party: "doctor" | "patient" }) {
  const { medicines, users } = useDashboardData();
  const state = RX_STATE[prescriptionState(rx)];
  const who = party === "doctor"
    ? users.find((u) => u.id === rx.patientId)?.name ?? "Unknown patient"
    : rx.uploaded ? (rx.doctorName || "Uploaded copy") : users.find((u) => u.id === rx.doctorId)?.name ?? "Doctor";
  return (
    <div className={cn(panelClass, "p-4")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{rx.id}</p>
          <p className="truncate text-xs text-muted-foreground">{party === "doctor" ? "Patient: " : ""}{who}</p>
        </div>
        <Badge variant={state.variant} className="shrink-0">{state.label}</Badge>
      </div>
      {rx.diagnosis && <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{rx.diagnosis}</p>}
      <ul className="mt-3 space-y-1.5 text-sm">
        {rx.items.slice(0, 4).map((i) => {
          const m = medicines.find((x) => x.id === i.medicineId);
          return (
            <li key={i.medicineId} className="flex items-center gap-2">
              <MedicineThumb medicine={m} className="size-7 rounded-md" px={28} />
              <span className="min-w-0 flex-1 truncate font-medium">{m ? `${m.brand} ${m.strength}` : "Removed medicine"}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{i.dose}</span>
            </li>
          );
        })}
        {rx.items.length > 4 && <li className="pl-9 text-xs text-muted-foreground">+{rx.items.length - 4} more</li>}
      </ul>
      <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">Issued {rx.issuedAt} · valid until {rx.validUntil}</p>
    </div>
  );
}

interface OrdersTableProps {
  orders: Order[];
  show?: { patient?: boolean; pharmacy?: boolean };
  actions?: (order: Order) => ReactNode;
  /** Extra content under the item list (for example an Rx compliance note). */
  note?: (order: Order) => ReactNode;
  empty?: string;
}

export function OrdersTable({ orders, show = { pharmacy: true }, actions, note, empty = "No orders yet." }: OrdersTableProps) {
  const { medicines, pharmacies, users } = useDashboardData();
  if (orders.length === 0) return <EmptyState icon={Package}>{empty}</EmptyState>;
  return (
    <TableCard>
      <Table className="table-stack">
        <TableHeader>
          <TableRow>
            <TableHead>Order</TableHead>
            {show.patient && <TableHead>Patient</TableHead>}
            {show.pharmacy && <TableHead>Pharmacy</TableHead>}
            <TableHead>Items</TableHead>
            <TableHead>Total</TableHead>
            <TableHead>Payment</TableHead>
            <TableHead>Status</TableHead>
            {actions && <TableHead className="text-right">Actions</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.map((o) => (
            <TableRow key={o.id}>
              <TableCell data-primary className="font-medium">
                {o.id}
                <div className="text-xs font-normal text-muted-foreground">{o.createdAt}{o.refillId && " · Refill"}</div>
              </TableCell>
              {show.patient && <TableCell data-label="Patient" className="whitespace-normal">{users.find((u) => u.id === o.patientId)?.name ?? "Unknown"}</TableCell>}
              {show.pharmacy && <TableCell data-label="Pharmacy" className="whitespace-normal">{pharmacies.find((p) => p.id === o.pharmacyId)?.name}</TableCell>}
              <TableCell data-label="Items" className="whitespace-normal">
                <div>
                  <ul className="space-y-1.5">
                    {o.lines.map((l) => {
                      const m = medicines.find((x) => x.id === l.medicineId);
                      return (
                        <li key={l.medicineId} className="flex items-center gap-2 max-md:justify-end">
                          <MedicineThumb medicine={m} className="size-7 rounded-md" px={28} />
                          <span>{m?.brand ?? "Removed medicine"} ×{l.quantity}</span>
                        </li>
                      );
                    })}
                  </ul>
                  {note?.(o)}
                </div>
              </TableCell>
              <TableCell data-label="Total" className="font-medium tabular-nums">{formatBDT(o.total)}</TableCell>
              <TableCell data-label="Payment"><PaymentBadge payment={o.payment} /></TableCell>
              <TableCell data-label="Status"><StatusBadge status={o.status} /></TableCell>
              {actions && <TableCell className="text-right"><div className="flex flex-wrap justify-end gap-2">{actions(o)}</div></TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableCard>
  );
}

/** Short order list for overview pages: id, who, items, total and status on one or two lines. */
export function RecentOrders({ orders, show = {}, empty = "No orders yet." }: { orders: Order[]; show?: { patient?: boolean; pharmacy?: boolean }; empty?: string }) {
  const { medicines, pharmacies, users } = useDashboardData();
  if (orders.length === 0) return <EmptyState icon={Package}>{empty}</EmptyState>;
  return (
    <ul className={cn(panelClass, "divide-y")}>
      {orders.map((o) => {
        const who = [
          show.patient && (users.find((u) => u.id === o.patientId)?.name ?? "Unknown"),
          show.pharmacy && (pharmacies.find((p) => p.id === o.pharmacyId)?.name ?? "Pharmacy"),
        ].filter(Boolean).join(" → ");
        const items = o.lines.map((l) => `${medicines.find((m) => m.id === l.medicineId)?.brand ?? "Removed medicine"} ×${l.quantity}`).join(", ");
        return (
          <li key={o.id} className="flex items-center gap-3 px-4 py-3">
            <MedicineThumbStack medicines={o.lines.map((l) => medicines.find((m) => m.id === l.medicineId))} max={2} className="hidden sm:flex" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
                {o.id} <span className="text-xs font-normal text-muted-foreground">{o.createdAt}</span>
              </p>
              <p className="truncate text-xs text-muted-foreground">{who ? `${who} · ` : ""}{items}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="text-sm font-semibold tabular-nums">{formatBDT(o.total)}</span>
              <StatusBadge status={o.status} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const PAYMENT_TONE: Record<Payment["status"], string> = {
  paid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  unpaid: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  refunded: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
};

/** Simulated payment state of an order. Orders saved before payments existed count as unpaid. */
export function PaymentBadge({ payment, align = "start" }: { payment?: Payment; align?: "start" | "end" }) {
  const p = payment ?? { method: "cod" as const, status: "unpaid" as const };
  const title = [p.ref && `Ref ${p.ref}`, p.account && `•••• ${p.account}`].filter(Boolean).join(" · ") || undefined;
  return (
    // In stacked (phone) tables the value side of a row is right-aligned.
    <span className={cn("flex flex-col gap-0.5", align === "end" ? "items-end" : "items-start max-md:items-end")} title={title}>
      <Badge variant="secondary" className={cn("capitalize", PAYMENT_TONE[p.status])}>{p.status}</Badge>
      {p.method !== "cod" && <span className="text-xs text-muted-foreground">{PAYMENT_LABEL[p.method]}</span>}
    </span>
  );
}

const REFILL_BADGE: Record<RefillState, { patient: string; pharmacy: string; tone: string }> = {
  ongoing: { patient: "Ongoing refill", pharmacy: "Ongoing refill", tone: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
  pending: { patient: "Waiting for pharmacy", pharmacy: "New request", tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  declined: { patient: "Declined by pharmacy", pharmacy: "Declined", tone: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  paused: { patient: "Paused", pharmacy: "Paused by patient", tone: "" },
  manual: { patient: "Reminder only", pharmacy: "Reminder only", tone: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300" },
};

/** Where a refill subscription stands, worded for the patient or for the pharmacy. */
export function RefillBadge({ refill, party = "patient", className }: { refill: Refill; party?: "patient" | "pharmacy"; className?: string }) {
  const b = REFILL_BADGE[refillState(refill)];
  return <Badge variant="secondary" className={cn(b.tone, className)}>{b[party]}</Badge>;
}

const STEP_TEXT: Partial<Record<OrderStatus, { label: string; loading: string }>> = {
  confirmed: { label: "Confirm", loading: "Confirming" },
  packed: { label: "Mark packed", loading: "Packing" },
  delivered: { label: "Mark delivered", loading: "Delivering" },
};

/** The button that moves an order one step forward. Until the patient has paid, it only says so. */
export function NextStepButton({ order, disabled }: { order: Order; disabled?: boolean }) {
  const { run } = useDashboardData();
  const report = useDecision();
  const next = NEXT_STATUS[order.status];
  const text = next && STEP_TEXT[next];
  if (!text) return null;
  if (needsPayment(order)) return <span className="self-center text-xs text-muted-foreground">Waiting for payment</span>;
  return (
    <Button
      size="sm" disabled={disabled}
      onClick={() => report(run("PATCH", `/api/orders/${order.id}`, { status: next }), { loading: `${text.loading} ${order.id}…`, success: `${order.id} is now ${next}.` })}
    >
      {text.label}
    </Button>
  );
}

const STEPS: { status: OrderStatus | "paid"; label: string }[] = [
  { status: "placed", label: "Placed" },
  { status: "paid", label: "Paid" },
  { status: "confirmed", label: "Confirmed" },
  { status: "packed", label: "Packed" },
  { status: "delivered", label: "Delivered" },
];

/** Step tracker for one order. Pre-orders wait before "Confirmed"; cancelled orders show a single badge. */
export function OrderTracker({ order }: { order: Order }) {
  const { status } = order;
  if (status === "cancelled") return <StatusBadge status="cancelled" />;
  const unpaid = needsPayment(order);
  const early = status === "placed" || status === "pre-order";
  const index = early ? (unpaid ? 0 : 1) : STEPS.findIndex((s) => s.status === status);
  const isDone = (i: number) => i <= index && !(STEPS[i].status === "paid" && unpaid);
  return (
    <ol className="flex items-center gap-1 text-xs" aria-label={`Order status: ${status}, ${unpaid ? "unpaid" : "paid"}`}>
      {STEPS.map((s, i) => (
        <li key={s.status} className="flex flex-1 items-center gap-1 last:flex-none">
          <span className={cn("flex items-center gap-1.5 whitespace-nowrap font-medium", isDone(i) ? "text-primary" : "text-muted-foreground")}>
            <span className={cn("flex size-5 items-center justify-center rounded-full border text-[10px]", isDone(i) ? "border-primary bg-primary text-primary-foreground" : "border-border")}>{i + 1}</span>
            <span className={cn(i === index ? "inline" : "hidden sm:inline")}>{i === 0 && status === "pre-order" ? "Pre-order" : s.label}</span>
          </span>
          {i < STEPS.length - 1 && <span className={cn("h-px flex-1", i < index ? "bg-primary" : "bg-border")} />}
        </li>
      ))}
    </ol>
  );
}

export const confirmAction = (text: string) => typeof window === "undefined" || window.confirm(text);
