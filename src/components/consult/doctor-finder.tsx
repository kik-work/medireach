"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Dialog } from "@base-ui/react/dialog";
import { CalendarClock, CheckCircle2, ClipboardList, MessageSquare, Search, Star, Stethoscope, TriangleAlert, Video, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/shared/page-header";
import { HowBookingWorks } from "@/components/consult/how-booking-works";
import { initials, useDoctorDirectory, type DoctorEntry } from "@/components/consult/parts";
import { useDashboardData } from "@/components/dashboard/data-provider";
import { EmptyState, Notice, selectClass, useFeedback } from "@/components/dashboard/shared";
import { api } from "@/lib/api";
import { formatBDT } from "@/lib/constants";
import { bookableDates, formatDay, freeSlots, MODE_LABEL, nextSlot } from "@/lib/consult";
import { doctorImage } from "@/lib/images";
import { SPECIALTY_NAMES } from "@/lib/specialties";
import type { TriageResult } from "@/lib/services/triage.service";
import { cn } from "@/lib/utils";
import type { Appointment, BusySlot, ConsultMode } from "@/lib/types";

/** Condition names are stored lowercase; show them sentence-case, with acronyms in capitals. */
const ACRONYMS = new Set(["pcos", "ecg"]);
const conditionLabel = (t: string) => (ACRONYMS.has(t) ? t.toUpperCase() : t.charAt(0).toUpperCase() + t.slice(1));

/** Doctors who can be booked first, then own city, then best rated. */
const bestFirst = (city?: string) => (a: DoctorEntry, b: DoctorEntry) =>
  Number(b.profile.accepting) - Number(a.profile.accepting) ||
  Number(b.user.city === city) - Number(a.user.city === city) ||
  b.profile.rating - a.profile.rating;

/** The doctor's sample photo, or their initials when there is none. */
function DoctorPhoto({ entry, className, size = 160, sizes = "80px" }: { entry: DoctorEntry; className?: string; size?: number; sizes?: string }) {
  const src = doctorImage(entry.profile.doctorId, size);
  return (
    <div className={cn("relative shrink-0 overflow-hidden bg-primary/10", className)}>
      {src ? (
        <Image src={src} alt="" fill sizes={sizes} className="object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-lg font-bold text-primary" aria-hidden>{initials(entry.user.name)}</span>
      )}
    </div>
  );
}

function DoctorCard({ entry, busy, onBook }: { entry: DoctorEntry; busy: BusySlot[]; onBook: () => void }) {
  const { profile: p, user } = entry;
  const next = nextSlot(p, busy);
  return (
    <article className={cn(
      "flex h-full flex-col gap-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-shadow hover:shadow-md",
      !next && "bg-card/50",
    )}>
      <div className="flex items-center gap-3">
        <DoctorPhoto entry={entry} className={cn("size-16 rounded-xl", !next && "opacity-70 grayscale")} sizes="64px" />
        <div className="min-w-0 flex-1">
          <h3 className="leading-snug font-semibold">{user.name}</h3>
          <p className={cn("text-sm", p.specialty ? "font-medium text-primary" : "text-muted-foreground")}>{p.specialty || "Specialty not added yet"}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            {p.specialty && (
              <>
                <span className="flex items-center gap-1" aria-label={`Rated ${p.rating.toFixed(1)} out of 5`}>
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />{p.rating.toFixed(1)}
                </span>
                <span>· {p.experienceYears} yrs</span>
              </>
            )}
            {user.city && <span>{p.specialty && "· "}{user.city}</span>}
          </p>
        </div>
      </div>

      <div className="mt-auto flex items-end justify-between gap-3 border-t pt-3">
        <div className="min-w-0">
          {p.specialty && <p className="font-semibold">{formatBDT(p.fee)}</p>}
          {next ? (
            <p className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
              <CalendarClock className="size-3.5 shrink-0" /><span className="sr-only">Next free time:</span> {formatDay(next.date)}, {next.time}
            </p>
          ) : (
            <p className="flex items-center gap-1 text-xs text-amber-700 dark:text-amber-400">
              <TriangleAlert className="size-3.5 shrink-0" /> {!p.specialty ? "Not taking bookings yet" : p.accepting ? "Fully booked" : "On leave"}
            </p>
          )}
        </div>
        <Button className="shrink-0 px-4" disabled={!next} onClick={onBook} aria-label={`Book ${user.name}`}>Book</Button>
      </div>
    </article>
  );
}

function DoctorGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

/** Booking form, shown in a sheet over the list so the doctor cards stay where they are. */
function BookingPanel({ entry, defaultReason }: { entry: DoctorEntry; defaultReason: string }) {
  const { busy, run } = useDashboardData();
  const { profile, user } = entry;
  const dates = useMemo(() => bookableDates().filter((d) => freeSlots(profile, d, busy).length > 0), [profile, busy]);
  const [date, setDate] = useState(dates[0] ?? "");
  const [time, setTime] = useState("");
  const [mode, setMode] = useState<ConsultMode>("video");
  const [reason, setReason] = useState(defaultReason);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState<Appointment | null>(null);
  const times = date ? freeSlots(profile, date, busy) : [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!date || !time) return setError("Choose a date and a time.");
    if (!reason.trim()) return setError("Tell the doctor why you want to consult.");
    setError(null);
    setSaving(true);
    const r = await run<Appointment>("POST", "/api/appointments", { doctorId: profile.doctorId, date, time, mode, reason });
    setSaving(false);
    if (!r.ok) return setError(r.error);
    setSent(r.data);
  }

  const doctorRow = (
    <div className="flex items-center gap-3 rounded-lg bg-muted/60 p-3">
      <DoctorPhoto entry={entry} className="size-12 rounded-full" size={120} sizes="48px" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{user.name}</p>
        <p className="text-xs text-muted-foreground">{profile.specialty} · {profile.qualifications}</p>
      </div>
    </div>
  );

  const header = (
    <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-card px-5 py-3">
      <Dialog.Title className="font-semibold">Book appointment</Dialog.Title>
      <Dialog.Close render={<Button type="button" size="icon-sm" variant="ghost" aria-label="Close" />}><X /></Dialog.Close>
    </div>
  );

  if (sent) {
    return (
      <>
        {header}
        <div className="space-y-4 p-5" role="status">
          <p className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-5" /> Request sent</p>
          {doctorRow}
          <p className="text-sm">{user.name} will approve your slot or suggest a new time. Attach your test reports now so the doctor can read them before the visit.</p>
          <p className="text-sm font-medium">{formatDay(sent.date)} at {sent.time} · {MODE_LABEL[sent.mode]}</p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/patient/appointments/${sent.id}`} className={buttonVariants()}>Attach reports</Link>
            <Link href="/patient/appointments" className={buttonVariants({ variant: "outline" })}>My appointments</Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {header}
      <form onSubmit={submit} className="space-y-5 p-5" noValidate>
        <div className="space-y-2">
          {doctorRow}
          {profile.treats.length > 0 && (
            <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">Treats:</span> {profile.treats.map(conditionLabel).join(", ")}</p>
          )}
        </div>
        {dates.length === 0 ? (
          <Notice kind="err">No free slots in the next 2 weeks. Choose another {profile.specialty} doctor.</Notice>
        ) : (
          <>
            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Date</legend>
              <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Date">
                {dates.map((d) => {
                  const [day, num, month] = formatDay(d).split(" ");
                  const on = date === d;
                  return (
                    <button
                      key={d} type="button" role="radio" aria-checked={on} onClick={() => { setDate(d); setTime(""); }}
                      className={cn("rounded-lg border px-1 py-1.5 text-center leading-tight transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/50 hover:bg-muted")}
                    >
                      <span className={cn("block text-[11px]", on ? "text-primary-foreground/80" : "text-muted-foreground")}>{day}</span>
                      <span className="block text-sm font-semibold">{num} {month}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">Time <span className="font-normal text-muted-foreground">· {times.length} free</span></legend>
              <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Time">
                {times.map((t) => (
                  <Button key={t} type="button" size="sm" role="radio" aria-checked={time === t} variant={time === t ? "default" : "outline"} onClick={() => setTime(t)}>{t}</Button>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="mb-2 text-sm font-medium">How do you want to consult?</legend>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Consultation type">
                <Button type="button" role="radio" aria-checked={mode === "video"} variant={mode === "video" ? "default" : "outline"} onClick={() => setMode("video")}><Video /> Video call</Button>
                <Button type="button" role="radio" aria-checked={mode === "chat"} variant={mode === "chat" ? "default" : "outline"} onClick={() => setMode("chat")}><MessageSquare /> Chat</Button>
              </div>
            </fieldset>

            <div className="space-y-2">
              <Label htmlFor="bk-reason">What is the problem?</Label>
              <Textarea id="bk-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Symptoms, how long, medicines you take…" />
            </div>

            <dl className="space-y-1.5 rounded-lg bg-muted/60 p-3 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">When</dt><dd className="font-medium">{date && time ? `${formatDay(date)}, ${time}` : "Choose a time"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Type</dt><dd className="font-medium">{MODE_LABEL[mode]}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Fee</dt><dd className="font-semibold">{formatBDT(profile.fee)}</dd></div>
            </dl>

            {error && <Notice kind="err">{error}</Notice>}
            <Button type="submit" className="h-10 w-full" disabled={saving}>{saving ? "Sending…" : "Request appointment"}</Button>
            <p className="text-xs text-muted-foreground">The fee is paid at the visit (demo: no payment is taken).</p>
          </>
        )}
      </form>
    </>
  );
}

function FinderResult({ result, directory, busy, city, onBook }: {
  result: TriageResult; directory: DoctorEntry[]; busy: BusySlot[]; city?: string; onBook: (id: string) => void;
}) {
  const entries = (ids: string[]) => ids.flatMap((id) => directory.filter((e) => e.profile.doctorId === id)).sort(bestFirst(city));
  const grid = (doctors: DoctorEntry[]) => (
    <DoctorGrid>
      {doctors.map((e) => <DoctorCard key={e.profile.doctorId} entry={e} busy={busy} onBook={() => onBook(e.profile.doctorId)} />)}
    </DoctorGrid>
  );
  return (
    <div className="space-y-8">
      {result.emergency && <Notice kind="err">{result.emergency}</Notice>}
      {result.doctorIds.length > 0 && grid(entries(result.doctorIds))}
      {result.fallback && <p className="text-sm">No exact match. Start with a general physician.</p>}
      {result.matches.map((m) => {
        const doctors = entries(m.doctorIds);
        return (
          <section key={m.specialty} className="space-y-3">
            <h3 className="flex items-center gap-2 text-lg font-semibold"><Stethoscope className="size-5 text-primary" /> {m.specialty}</h3>
            <div className="space-y-1.5 text-sm">
              {!result.fallback && (
                <p className="flex gap-2 text-amber-800 dark:text-amber-300"><TriangleAlert className="mt-0.5 size-4 shrink-0" /> {m.caution}</p>
              )}
              <p className="flex gap-2 text-muted-foreground"><ClipboardList className="mt-0.5 size-4 shrink-0" /> <span>Keep ready: {m.reports.join(", ")}</span></p>
            </div>
            {doctors.length === 0 ? (
              <p className="text-sm text-muted-foreground">No verified {m.specialty} doctor is listed yet.</p>
            ) : (
              grid(doctors)
            )}
          </section>
        );
      })}
      <p className="text-xs text-muted-foreground">{result.disclaimer}</p>
    </div>
  );
}

export function PatientDoctors({ initialSpecialty = "" }: { initialSpecialty?: string }) {
  const { busy, me, refresh } = useDashboardData();
  const directory = useDoctorDirectory();
  const { show, node } = useFeedback();
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");
  const [result, setResult] = useState<TriageResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [specialty, setSpecialty] = useState(SPECIALTY_NAMES.includes(initialSpecialty) ? initialSpecialty : "");
  const [openOnly, setOpenOnly] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const shown = directory
    .filter((e) => (!specialty || e.profile.specialty === specialty) && (!openOnly || e.profile.accepting))
    .sort(bestFirst(me.city));
  const picked = directory.find((e) => e.profile.doctorId === selected);

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 2) return show("err", "Enter a doctor's name, or describe your symptoms.");
    setQuery(q);
    setLoading(true);
    const r = await api<TriageResult>("POST", "/api/doctors/suggest", { query: q });
    // A doctor approved after this page loaded is not in the directory yet.
    const found = r.ok ? [...r.data.doctorIds, ...r.data.matches.flatMap((m) => m.doctorIds)] : [];
    if (found.some((id) => !directory.some((e) => e.profile.doctorId === id))) await refresh();
    setLoading(false);
    if (!r.ok) return show("err", r.error);
    setResult(r.data);
    setAsked(q);
  }

  function clearSearch() {
    setResult(null);
    setAsked("");
    setQuery("");
  }

  return (
    <>
      <PageHeader title="Find a doctor" actions={<HowBookingWorks />} />

      <div className="space-y-5">
        <form
          onSubmit={(e) => { e.preventDefault(); void ask(query); }}
          className="flex items-center gap-2 rounded-xl bg-card p-2 pl-4 ring-1 ring-foreground/10 focus-within:ring-2 focus-within:ring-primary"
          noValidate
        >
          <Search className="size-5 shrink-0 text-primary" />
          <Input
            className="h-11 border-0 px-1 text-base focus-visible:ring-0 md:text-base"
            value={query} onChange={(e) => setQuery(e.target.value)} maxLength={300}
            placeholder="Doctor's name or your problem, e.g. knee pain" aria-label="Doctor's name, symptoms or disease"
          />
          <Button type="submit" className="h-11 px-4 sm:px-6" disabled={loading}>{loading ? "Finding…" : "Find"}</Button>
        </form>
        {node}

        {result ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <h2 className="min-w-0 text-sm" aria-live="polite">Doctors for <span className="font-semibold">“{asked}”</span></h2>
              <Button variant="outline" onClick={clearSearch}><X /> Clear</Button>
            </div>
            <FinderResult result={result} directory={directory} busy={busy} city={me.city} onBook={setSelected} />
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <h2 className="font-semibold" aria-live="polite">{shown.length} doctor{shown.length === 1 ? "" : "s"}</h2>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Switch checked={openOnly} onCheckedChange={setOpenOnly} /> Available only
                </label>
                <select className={cn(selectClass, "w-auto")} value={specialty} onChange={(e) => setSpecialty(e.target.value)} aria-label="Specialty">
                  <option value="">All specialties</option>
                  {SPECIALTY_NAMES.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
            </div>
            {shown.length === 0 ? (
              <EmptyState icon={Stethoscope}>No doctor matches these filters.</EmptyState>
            ) : (
              <DoctorGrid>
                {shown.map((e) => <DoctorCard key={e.profile.doctorId} entry={e} busy={busy} onBook={() => setSelected(e.profile.doctorId)} />)}
              </DoctorGrid>
            )}
          </>
        )}

        <p className="text-xs text-muted-foreground">Doctor photos are sample images.</p>
      </div>

      {picked && (
        <Dialog.Root open onOpenChange={(open) => { if (!open) setSelected(null); }}>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-50 animate-in bg-black/40 duration-200 fade-in motion-reduce:animate-none" />
            <Dialog.Popup className="dashboard-ui fixed inset-y-0 right-0 z-50 w-full max-w-md animate-in overflow-y-auto bg-card text-card-foreground shadow-xl outline-none duration-200 slide-in-from-right motion-reduce:animate-none">
              <BookingPanel key={picked.profile.doctorId} entry={picked} defaultReason={result?.doctorIds.length ? "" : asked} />
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  );
}
