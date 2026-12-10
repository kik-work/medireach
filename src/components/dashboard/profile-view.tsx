"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck, CalendarCheck, Database, Eye, EyeOff, FileText, Fingerprint, IdCard, KeyRound, LockKeyhole, Mail, MapPin, Package, Pencil, Phone, Pill, Repeat, ShieldCheck, Store, Trash2, UserRound,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { useAuth } from "@/components/auth/auth-provider";
import { PracticeProfile } from "@/components/consult/appointments";
import { Avatar } from "@/components/consult/parts";
import { useDashboardData } from "@/components/dashboard/data-provider";
import { Notice, selectClass, useFeedback } from "@/components/dashboard/shared";
import { api } from "@/lib/api";
import { isLive } from "@/lib/consult";
import { CITIES, ROLE_LABEL } from "@/lib/constants";
import { doctorImage } from "@/lib/images";
import { isPrescriptionValid } from "@/lib/rules";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/types";

const MIN_PASSWORD = 6;

const REG_LABEL: Partial<Record<Role, string>> = {
  doctor: "BMDC registration no.",
  pharmacist: "Pharmacy Council registration no.",
};

const STATUS_NOTE: Record<string, string> = {
  pending: "Waiting for the admin team to verify your registration.",
  rejected: "Your registration was rejected. Contact the MediReach admin team.",
  suspended: "Your account is suspended. Contact the MediReach admin team.",
};

const isEmail = (identifier: string) => identifier.includes("@");

/** One labelled value in the profile, with an icon. */
function Field({ icon: Icon, label, children, className }: { icon: LucideIcon; label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-3 rounded-lg bg-muted/40 p-3", className)}>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></span>
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 break-words text-sm font-medium">{children}</dd>
      </div>
    </div>
  );
}

/** Password box with a show/hide switch for what the user is typing. */
function PasswordInput({ id, value, onChange, autoComplete }: { id: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input id={id} type={visible ? "text" : "password"} className="h-10 pr-11" value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} />
      <Button
        type="button" variant="ghost" size="icon-sm" className="absolute right-1 top-1/2 -translate-y-1/2"
        onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}
      >
        {visible ? <EyeOff /> : <Eye />}
      </Button>
    </div>
  );
}

/** Photo (doctors), name, role and verification state. */
function IdentityCard() {
  const { me } = useDashboardData();
  const note = me.role === "doctor" || me.role === "pharmacist" ? STATUS_NOTE[me.status] : undefined;
  return (
    <div className="relative overflow-hidden rounded-xl bg-gradient-to-br from-primary to-primary/75 p-5 text-primary-foreground sm:p-6">
      <div className="absolute inset-0 bg-[radial-gradient(circle,rgb(255_255_255/0.14)_1px,transparent_1px)] [background-size:18px_18px] [mask-image:linear-gradient(to_left,black,transparent_70%)]" aria-hidden />
      <div className="relative flex flex-wrap items-center gap-4">
        <Avatar name={me.name} src={doctorImage(me.id, 240)} className="size-20 text-xl ring-4 ring-white/25" />
        <div className="min-w-0 flex-1">
          <p className="text-xl font-bold leading-tight sm:text-2xl">{me.name}</p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-primary-foreground/85">
            <span className="inline-flex items-center gap-1.5"><BadgeCheck className="size-4" /> {ROLE_LABEL[me.role]}</span>
            {me.city && <span className="inline-flex items-center gap-1.5"><MapPin className="size-4" /> {me.city}</span>}
          </p>
        </div>
        <span className="rounded-full bg-white/90 p-0.5"><StatusBadge status={me.status} /></span>
      </div>
      {note && <p className="relative mt-4 rounded-lg bg-black/15 px-3 py-2 text-sm">{note}</p>}
    </div>
  );
}

/** Name, login, city and the fields only the admin can change. View mode with an Edit switch. */
function AccountDetails() {
  const { me, run } = useDashboardData();
  const { refresh } = useAuth();
  const { show, node } = useFeedback();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", city: "", identifier: "", currentPassword: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  // The server normalises the login (lowercase email, digits-only phone); this only decides whether to ask for the password.
  const loginChanged = form.identifier.trim().toLowerCase() !== me.identifier.toLowerCase();
  const reg = REG_LABEL[me.role];

  function startEdit() {
    setForm({ name: me.name, city: me.city ?? CITIES[0], identifier: me.identifier, currentPassword: "" });
    setError(null);
    setEditing(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return setError("Enter your full name.");
    if (loginChanged && !form.currentPassword) return setError("Enter your current password to change your email or phone.");
    setBusy(true);
    const r = await run("PATCH", "/api/auth/me", {
      name: form.name, city: form.city, identifier: form.identifier, ...(loginChanged && { currentPassword: form.currentPassword }),
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    await refresh();
    setEditing(false);
    show("ok", "Profile updated.");
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2"><UserRound className="size-4 text-primary" /> Personal information</CardTitle>
        {!editing && <Button size="sm" variant="outline" onClick={startEdit}><Pencil /> Edit</Button>}
      </CardHeader>
      <CardContent className="space-y-4">
        {node}
        {editing ? (
          <form onSubmit={save} className="grid gap-4 sm:grid-cols-2" noValidate>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="pf-name">Full name</Label>
              <Input id="pf-name" className="h-10" value={form.name} onChange={(e) => set("name")(e.target.value)} maxLength={80} autoComplete="name" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-login">Email or phone (used to log in)</Label>
              <Input id="pf-login" className="h-10" value={form.identifier} onChange={(e) => set("identifier")(e.target.value)} autoComplete="username" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pf-city">City</Label>
              <select id="pf-city" className={selectClass} value={form.city} onChange={(e) => set("city")(e.target.value)}>
                {CITIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            {loginChanged && (
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pf-current">Current password (needed to change your login)</Label>
                <PasswordInput id="pf-current" value={form.currentPassword} onChange={set("currentPassword")} autoComplete="current-password" />
              </div>
            )}
            <p className="text-xs text-muted-foreground sm:col-span-2">
              Your role, account status{reg ? ` and ${reg.replace(/ no\.$/, " number")}` : ""} were checked by the admin team, so only they can change them.
            </p>
            {error && <div className="sm:col-span-2"><Notice kind="err">{error}</Notice></div>}
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" className="h-10" disabled={busy}>{busy ? "Saving…" : "Save changes"}</Button>
              <Button type="button" variant="outline" className="h-10" onClick={() => setEditing(false)}>Cancel</Button>
            </div>
          </form>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field icon={UserRound} label="Full name">{me.name}</Field>
            <Field icon={isEmail(me.identifier) ? Mail : Phone} label={isEmail(me.identifier) ? "Email (login)" : "Phone (login)"}>{me.identifier || "-"}</Field>
            <Field icon={MapPin} label="City">{me.city ?? "-"}</Field>
            <Field icon={BadgeCheck} label="Role">{ROLE_LABEL[me.role]}</Field>
            <Field icon={ShieldCheck} label="Account status"><StatusBadge status={me.status} /></Field>
            {reg && <Field icon={IdCard} label={reg}>{me.registrationNo || "-"}</Field>}
            <Field icon={Fingerprint} label="Account ID"><span className="font-mono text-xs">{me.id}</span></Field>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * The password is stored as a salted one-way hash, so it cannot be shown, only replaced.
 * The card shows a masked placeholder and a form to set a new one.
 */
function PasswordCard() {
  const { show, node } = useFeedback();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ current: "", next: "", confirm: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  function close() {
    setForm({ current: "", next: "", confirm: "" });
    setError(null);
    setEditing(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.current) return setError("Enter your current password.");
    if (form.next.length < MIN_PASSWORD) return setError(`The new password must be at least ${MIN_PASSWORD} characters.`);
    if (form.next !== form.confirm) return setError("The two new passwords do not match.");
    setBusy(true);
    const r = await api("POST", "/api/auth/password", { currentPassword: form.current, newPassword: form.next });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    close();
    show("ok", "Password changed. Use the new one next time you log in.");
  }

  return (
    <Card className="h-fit">
      <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="size-4 text-primary" /> Password</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {node}
        <div className="flex items-center gap-3 rounded-lg bg-muted/40 p-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><LockKeyhole className="size-4" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted-foreground">Current password</p>
            <p className="font-mono text-base tracking-[0.3em]" aria-label="Hidden">••••••••</p>
          </div>
          {!editing && <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil /> Change</Button>}
        </div>
        <p className="text-xs text-muted-foreground">
          MediReach stores only a scrambled one-way hash of your password, so nobody can read it back, not even the admin team. You can replace it at any time.
        </p>
        {editing && (
          <form onSubmit={save} className="space-y-3" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="pw-current">Current password</Label>
              <PasswordInput id="pw-current" value={form.current} onChange={set("current")} autoComplete="current-password" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-next">New password</Label>
              <PasswordInput id="pw-next" value={form.next} onChange={set("next")} autoComplete="new-password" />
              <p className="text-xs text-muted-foreground">At least {MIN_PASSWORD} characters.</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-confirm">Repeat new password</Label>
              <PasswordInput id="pw-confirm" value={form.confirm} onChange={set("confirm")} autoComplete="new-password" />
            </div>
            {error && <Notice kind="err">{error}</Notice>}
            <div className="flex gap-2">
              <Button type="submit" className="h-10 flex-1" disabled={busy}>{busy ? "Saving…" : "Update password"}</Button>
              <Button type="button" variant="outline" className="h-10" onClick={close}>Cancel</Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

/** Patient: counts of their records, each linking to its page. */
function PatientActivity() {
  const d = useDashboardData();
  const rows = [
    { label: "Upcoming visits", value: d.appointments.filter(isLive).length, icon: CalendarCheck, href: "/patient/appointments" },
    { label: "Valid prescriptions", value: d.prescriptions.filter(isPrescriptionValid).length, icon: FileText, href: "/patient/prescriptions" },
    { label: "Orders", value: d.orders.length, icon: Package, href: "/patient/orders" },
    { label: "Active refills", value: d.refills.filter((r) => r.active).length, icon: Repeat, href: "/patient/refills" },
  ];
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Pill className="size-4 text-primary" /> My care at a glance</CardTitle></CardHeader>
      <CardContent>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {rows.map((r) => (
            <li key={r.label}>
              <Link href={r.href} className="flex flex-col gap-1 rounded-lg bg-muted/40 p-3 transition hover:bg-muted">
                <r.icon className="size-4 text-primary" />
                <span className="text-xl font-semibold tabular-nums">{r.value}</span>
                <span className="text-xs text-muted-foreground">{r.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

/** Pharmacist: the pharmacy linked to the account. Its details are edited on the My pharmacy page. */
function PharmacyCard() {
  const p = useDashboardData().pharmacies[0];
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2"><Store className="size-4 text-primary" /> My pharmacy</CardTitle>
        {p && <Link href="/pharmacist/pharmacy" className={buttonVariants({ size: "sm", variant: "outline" })}><Pencil /> Edit pharmacy</Link>}
      </CardHeader>
      <CardContent>
        {p ? (
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field icon={Store} label="Pharmacy">{p.name}</Field>
            <Field icon={IdCard} label="Licence no.">{p.licenseNo}</Field>
            <Field icon={MapPin} label="Address" className="sm:col-span-2">{[p.address, p.area, p.city].filter(Boolean).join(", ")}</Field>
            <Field icon={Phone} label="Phone">{p.phone || "-"}</Field>
            <Field icon={ShieldCheck} label="Licence status"><StatusBadge status={p.status} /></Field>
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">No pharmacy is linked to your account. Contact the admin team.</p>
        )}
      </CardContent>
    </Card>
  );
}

/** Admin: what this account can do, with links. */
function AdminAccess() {
  const links = [
    { href: "/admin/doctors", label: "Doctors" },
    { href: "/admin/pharmacies", label: "Pharmacies" },
    { href: "/admin/medicines", label: "Medicine database" },
    { href: "/admin/orders", label: "Orders" },
  ];
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" /> Admin access</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">This account verifies doctors, pharmacists and pharmacies, reviews uploaded prescriptions, manages the medicine database and can cancel orders.</p>
        <div className="flex flex-wrap gap-2">
          {links.map((l) => <Link key={l.href} href={l.href} className={buttonVariants({ size: "sm", variant: "outline" })}>{l.label}</Link>)}
        </div>
      </CardContent>
    </Card>
  );
}

interface StorageUsage {
  mode: "file" | "mongo" | "readonly";
  usedBytes: number | null;
  limitBytes: number;
}

const toMB = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

/** Admin: how full MongoDB is, and a button that deletes everything users added. */
function DatabaseCard() {
  const { run } = useDashboardData();
  const { show, node } = useFeedback();
  const [usage, setUsage] = useState<StorageUsage | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadUsage = useCallback(async () => {
    const r = await api<StorageUsage>("GET", "/api/database");
    if (r.ok) setUsage(r.data);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
    void loadUsage();
  }, [loadUsage]);

  function close() {
    setPassword("");
    setError(null);
    setConfirming(false);
  }

  async function clear(e: React.FormEvent) {
    e.preventDefault();
    if (!password) return setError("Enter your password.");
    setBusy(true);
    const r = await run("DELETE", "/api/database", { currentPassword: password });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    close();
    show("ok", "Database cleared. MediReach is back to its sample data.");
    void loadUsage();
  }

  const percent = usage?.usedBytes == null ? null : Math.min(100, (usage.usedBytes / usage.limitBytes) * 100);
  const nearlyFull = percent !== null && percent >= 80;

  return (
    <Card className="h-fit">
      <CardHeader><CardTitle className="flex items-center gap-2"><Database className="size-4 text-primary" /> Database</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {node}
        {usage && percent !== null && (
          <div className="space-y-1.5">
            <div className="flex justify-between gap-3 text-sm">
              <span className="text-muted-foreground">MongoDB storage</span>
              <span className="font-medium tabular-nums">{toMB(usage.usedBytes ?? 0)} of {toMB(usage.limitBytes)} MB</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="MongoDB storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
              <div className={cn("h-full rounded-full", nearlyFull ? "bg-destructive" : "bg-primary")} style={{ width: `${percent}%` }} />
            </div>
            {nearlyFull && <p className="text-xs text-destructive">Almost full. Clear the database before saving stops working.</p>}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Deletes every sign-up, order, prescription, appointment and uploaded file, and returns MediReach to its sample data. Your admin login stays the same.
        </p>
        {confirming ? (
          <form onSubmit={clear} className="space-y-3" noValidate>
            <Notice kind="err">This deletes the data of every user and cannot be undone.</Notice>
            <div className="space-y-1.5">
              <Label htmlFor="db-password">Your password</Label>
              <PasswordInput id="db-password" value={password} onChange={setPassword} autoComplete="current-password" />
            </div>
            {error && <Notice kind="err">{error}</Notice>}
            <div className="flex gap-2">
              <Button type="submit" variant="destructive" className="h-10 flex-1" disabled={busy}>{busy ? "Clearing…" : "Delete all data"}</Button>
              <Button type="button" variant="outline" className="h-10" onClick={close} disabled={busy}>Cancel</Button>
            </div>
          </form>
        ) : (
          <Button variant="destructive" className="h-10 w-full" onClick={() => setConfirming(true)}><Trash2 /> Clear database</Button>
        )}
      </CardContent>
    </Card>
  );
}

/** "My profile" page for every role: who you are, how you log in, and your password. */
export function ProfileView() {
  const d = useDashboardData();
  const role = d.me.role;
  return (
    <>
      <PageHeader title="My profile" description="Your account details and sign-in settings. Edit your name, city, login or password here." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <IdentityCard />
          <AccountDetails />
          {role === "patient" && <PatientActivity />}
          {role === "doctor" && <PracticeProfile profile={d.doctorProfiles[0]} status={d.me.status} />}
          {role === "pharmacist" && <PharmacyCard />}
          {role === "admin" && <AdminAccess />}
        </div>
        <div className="min-w-0 space-y-6 xl:sticky xl:top-24 xl:self-start">
          <PasswordCard />
          {role === "admin" && <DatabaseCard />}
        </div>
      </div>
    </>
  );
}
