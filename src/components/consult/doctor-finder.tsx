"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CalendarCheck, Check, CheckCircle2, ClipboardList, MessageSquare, Search, ShieldAlert, Sparkles, Star, Stethoscope, TriangleAlert, Video, X,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/shared/page-header";
import { initials, useDoctorDirectory, type DoctorEntry } from "@/components/consult/parts";
import { useDashboardData } from "@/components/dashboard/data-provider";
import { EmptyState, Notice, panelClass, useFeedback } from "@/components/dashboard/shared";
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

const EXAMPLES = ["High blood pressure and headache", "My blood sugar is high", "Skin rash and itching", "My child has fever", "Knee pain when walking"];

/** Doctors who can be booked first, then own city, then best rated. */
const bestFirst = (city?: string) => (a: DoctorEntry, b: DoctorEntry) =>
  Number(b.profile.accepting) - Number(a.profile.accepting) ||
  Number(b.user.city === city) - Number(a.user.city === city) ||
  b.profile.rating - a.profile.rating;

/** Numbered heading that walks the patient through the three booking steps. */
function Step({ n, title, hint }: { n: number; title: string; hint?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">{n}</span>
      <div className="min-w-0">
        <h2 className="text-base leading-7 font-semibold">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-2">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="truncate text-sm font-semibold">{value}</dd>
    </div>
  );
}

function DoctorCard({
  entry, busy, selected, others, onBook,
}: { entry: DoctorEntry; busy: BusySlot[]; selected: boolean; others: number; onBook: () => void }) {
  const { profile: p, user } = entry;
  const next = nextSlot(p, busy);
  const extra = p.treats.length - 3;
  return (
    <article className={cn(
      "flex h-full flex-col rounded-xl bg-card p-4 ring-1 ring-foreground/10 transition-shadow hover:shadow-md",
      selected && "ring-2 ring-primary",
      !p.accepting && "bg-muted/40",
    )}>
      <div className="flex gap-4">
        <div className="relative">
          <DoctorPhoto entry={entry} className={cn("size-20 rounded-xl", !p.accepting && "opacity-70 grayscale")} />
          <span
            className={cn("absolute -right-1 -bottom-1 size-4 rounded-full ring-2 ring-card", next ? "bg-emerald-500" : "bg-muted-foreground/50")}
            title={next ? "Taking appointments" : "Not bookable right now"}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate leading-snug font-semibold">{user.name}</h3>
            <span className="flex shrink-0 items-center gap-1 text-sm font-medium" aria-label={`Rated ${p.rating.toFixed(1)} out of 5`}>
              <Star className="size-3.5 fill-amber-400 text-amber-400" />{p.rating.toFixed(1)}
            </span>
          </div>
          <p className="text-sm font-medium text-primary">{p.specialty}</p>
          <p className="truncate text-xs text-muted-foreground" title={p.qualifications}>{p.qualifications}</p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-3 divide-x rounded-lg bg-muted/60 py-2 text-center">
        <Stat label="Experience" value={`${p.experienceYears} yrs`} />
        <Stat label="City" value={user.city ?? "—"} />
        <Stat label="Fee" value={formatBDT(p.fee)} />
      </dl>

      <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Treats">
        {p.treats.slice(0, 3).map((t) => (
          <span key={t} className="rounded-full bg-secondary px-2 py-0.5 text-xs text-secondary-foreground">{conditionLabel(t)}</span>
        ))}
        {extra > 0 && <span className="text-xs text-muted-foreground" title={p.treats.slice(3).join(", ")}>+{extra} more</span>}
      </div>

      <div className="mt-auto pt-4">
        <div className="flex items-center justify-between gap-3 border-t pt-3">
          {p.accepting ? (
            next ? (
              <p className="min-w-0 text-xs leading-tight">
                <span className="block text-muted-foreground">Next free slot</span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400">{formatDay(next.date)}, {next.time}</span>
              </p>
            ) : (
              <p className="min-w-0 text-xs font-medium text-amber-700 dark:text-amber-400">Fully booked for the next 2 weeks</p>
            )
          ) : (
            <p className="flex min-w-0 items-start gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
              <TriangleAlert className="mt-px size-3.5 shrink-0" />
              <span>On leave.{others > 0 ? ` ${others} other ${p.specialty} doctor${others > 1 ? "s are" : " is"} available.` : ""}</span>
            </p>
          )}
          <Button size="sm" className="shrink-0" variant={selected ? "secondary" : "default"} disabled={!next} onClick={onBook}>
            {selected ? <><Check /> Selected</> : "Book"}
          </Button>
        </div>
      </div>
    </article>
  );
}

function DoctorGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

function BookingPanel({ entry, defaultReason, onClose }: { entry: DoctorEntry; defaultReason: string; onClose: () => void }) {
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
        <p className="truncate font-semibold">{user.name}</p>
        <p className="truncate text-xs text-muted-foreground">{profile.specialty} · {formatBDT(profile.fee)}</p>
      </div>
      {!sent && (
        <Button type="button" size="icon-sm" variant="ghost" onClick={onClose} aria-label="Choose another doctor"><X /></Button>
      )}
    </div>
  );

  if (sent) {
    return (
      <section id="booking" className={cn(panelClass, "h-fit scroll-mt-24 space-y-4 p-5 ring-emerald-300 xl:sticky xl:top-24 dark:ring-emerald-900")}>
        <p className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400"><CheckCircle2 className="size-5" /> Request sent</p>
        {doctorRow}
        <p className="text-sm">{user.name} will approve your slot or suggest a new time. Attach your test reports now so the doctor can read them before the visit.</p>
        <p className="text-sm font-medium">{formatDay(sent.date)} at {sent.time} · {MODE_LABEL[sent.mode]}</p>
        <div className="flex flex-wrap gap-2">
          <Link href={`/patient/appointments/${sent.id}`} className={buttonVariants()}>Attach reports</Link>
          <Link href="/patient/appointments" className={buttonVariants({ variant: "outline" })}>My appointments</Link>
        </div>
      </section>
    );
  }

  return (
    <section id="booking" className={cn(panelClass, "h-fit scroll-mt-24 xl:sticky xl:top-24")}>
      <div className="space-y-4 border-b p-5">
        <Step n={3} title="Pick a time" hint="The doctor confirms your request." />
        {doctorRow}
      </div>
      <form onSubmit={submit} className="space-y-5 p-5" noValidate>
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
    </section>
  );
}

function HowItWorks() {
  const steps = [
    "Describe your problem, or browse all doctors.",
    "Pick a doctor who is taking appointments.",
    "Choose a free time. The doctor confirms it.",
    "Join by video call or chat, share reports and get a digital prescription.",
  ];
  return (
    <aside className={cn(panelClass, "hidden h-fit space-y-4 p-5 xl:sticky xl:top-24 xl:block")}>
      <p className="flex items-center gap-2 font-semibold"><CalendarCheck className="size-4 text-primary" /> How booking works</p>
      <ol className="space-y-3">
        {steps.map((s, i) => (
          <li key={s} className="flex gap-3 text-sm">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{i + 1}</span>
            <span className="text-muted-foreground">{s}</span>
          </li>
        ))}
      </ol>
      <p className="border-t pt-3 text-xs text-muted-foreground">The fee is paid at the visit. Doctor photos are sample images.</p>
    </aside>
  );
}

function FinderResult({ result, directory, busy, city, selected, onBook, onShowAll, openCount }: {
  result: TriageResult; directory: DoctorEntry[]; busy: BusySlot[]; city?: string; selected: string | null;
  onBook: (id: string) => void; onShowAll: (specialty: string) => void; openCount: (specialty: string) => number;
}) {
  return (
    <div className="space-y-4">
      {result.emergency && <Notice kind="err">{result.emergency}</Notice>}
      {result.fallback && (
        <p className="text-sm text-muted-foreground">We could not match those words to a specialty. A general physician is a safe first step and can refer you.</p>
      )}
      {result.matches.map((m) => {
        const doctors = m.doctorIds.flatMap((id) => directory.filter((e) => e.profile.doctorId === id)).sort(bestFirst(city));
        return (
          <div key={m.specialty} className={panelClass}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-primary/5 px-5 py-3">
              <h3 className="flex items-center gap-2 font-semibold"><Stethoscope className="size-4 text-primary" /> {m.specialty}</h3>
              <span className="text-xs text-muted-foreground">{doctors.length} doctor{doctors.length === 1 ? "" : "s"} · {openCount(m.specialty)} taking appointments</span>
            </div>
            <div className="space-y-4 p-5">
              <p className="text-sm">{m.blurb}{m.matched.length > 0 && <span className="text-muted-foreground"> Matched: {m.matched.join(", ")}.</span>}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0" />
                  <p><span className="block font-medium">Be careful</span>{m.caution}</p>
                </div>
                <div className="flex gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
                  <ClipboardList className="mt-0.5 size-4 shrink-0 text-primary" />
                  <p><span className="block font-medium">Keep ready</span><span className="text-muted-foreground">{m.reports.join(", ")}</span></p>
                </div>
              </div>
              {doctors.length === 0 ? (
                <p className="text-sm text-muted-foreground">No verified {m.specialty} doctor is listed yet.</p>
              ) : (
                <DoctorGrid>
                  {doctors.map((e) => (
                    <DoctorCard key={e.profile.doctorId} entry={e} busy={busy} selected={selected === e.profile.doctorId} others={openCount(m.specialty)} onBook={() => onBook(e.profile.doctorId)} />
                  ))}
                </DoctorGrid>
              )}
              <Button variant="outline" size="sm" onClick={() => onShowAll(m.specialty)}>See all {m.specialty} doctors</Button>
            </div>
          </div>
        );
      })}
      <p className="text-xs text-muted-foreground">{result.disclaimer}</p>
    </div>
  );
}

export function PatientDoctors({ initialSpecialty = "" }: { initialSpecialty?: string }) {
  const { busy, me } = useDashboardData();
  const directory = useDoctorDirectory();
  const { show, node } = useFeedback();
  const [query, setQuery] = useState("");
  const [asked, setAsked] = useState("");
  const [result, setResult] = useState<TriageResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [specialty, setSpecialty] = useState(SPECIALTY_NAMES.includes(initialSpecialty) ? initialSpecialty : "");
  const [openOnly, setOpenOnly] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  const openCount = (s: string) => directory.filter((e) => e.profile.specialty === s && e.profile.accepting).length;
  const shown = directory
    .filter((e) => (!specialty || e.profile.specialty === specialty) && (!openOnly || e.profile.accepting))
    .sort(bestFirst(me.city));
  const picked = directory.find((e) => e.profile.doctorId === selected);

  async function ask(text: string) {
    const q = text.trim();
    if (q.length < 2) return show("err", "Describe your symptoms or condition.");
    setQuery(q);
    setLoading(true);
    const r = await api<TriageResult>("POST", "/api/doctors/suggest", { query: q });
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

  function book(id: string) {
    setSelected(id);
    setTimeout(() => document.getElementById("booking")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  function showAll(s: string) {
    setSpecialty(s);
    setTimeout(() => document.getElementById("all-doctors")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  return (
    <>
      <PageHeader title="Find a doctor" description="Tell us what is wrong, pick a doctor, then choose a time. You can consult by video call or chat." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-8">
          <section className={cn(panelClass, "space-y-4 p-5")}>
            <Step n={1} title="What is the problem?" hint="Describe it in your own words. We suggest the right kind of doctor. You can also skip this and browse below." />
            <form onSubmit={(e) => { e.preventDefault(); void ask(query); }} className="flex flex-col gap-2 sm:flex-row" noValidate>
              <div className="relative flex-1">
                <Sparkles className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-primary" />
                <Input className="h-11 pl-9 text-base sm:text-sm" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={300} placeholder="e.g. high blood pressure and headache" aria-label="Describe your symptoms or disease" />
              </div>
              <Button type="submit" className="h-11 px-4" disabled={loading}><Search /> {loading ? "Finding…" : "Find doctors"}</Button>
            </form>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-muted-foreground">Try:</span>
              {EXAMPLES.map((x) => (
                <button key={x} type="button" onClick={() => void ask(x)} className="rounded-full border bg-background px-3 py-1 transition-colors hover:border-primary hover:text-primary">{x}</button>
              ))}
            </div>
            {node}
          </section>

          <section className="space-y-5">
            <Step n={2} title="Choose a doctor" hint="Green dot = taking appointments. Available doctors in your city are listed first." />

            {result && (
              <div aria-live="polite" className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm">Suggested for <span className="font-semibold">“{asked}”</span></p>
                  <Button variant="ghost" size="sm" onClick={clearSearch}><X /> Clear</Button>
                </div>
                <FinderResult
                  result={result} directory={directory} busy={busy} city={me.city} selected={selected}
                  onBook={book} onShowAll={showAll} openCount={openCount}
                />
              </div>
            )}

            <div id="all-doctors" className="scroll-mt-20 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h3 className="font-semibold">{specialty ? `${specialty} doctors` : "All doctors"}</h3>
                  <p className="text-xs text-muted-foreground">{shown.length} doctor{shown.length === 1 ? "" : "s"} · photos are sample images</p>
                </div>
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" className="size-4 accent-primary" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
                  Taking appointments only
                </label>
              </div>
              <div className="scrollbar-none -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Filter by specialty">
                {["", ...SPECIALTY_NAMES].map((s) => (
                  <Button key={s || "all"} size="sm" className="shrink-0 rounded-full" variant={specialty === s ? "default" : "outline"} aria-pressed={specialty === s} onClick={() => setSpecialty(s)}>
                    {s || "All"}{s && <span className="opacity-70">{directory.filter((e) => e.profile.specialty === s).length}</span>}
                  </Button>
                ))}
              </div>
              {shown.length === 0 ? (
                <EmptyState icon={Stethoscope}>No doctor matches these filters.</EmptyState>
              ) : (
                <DoctorGrid>
                  {shown.map((e) => (
                    <DoctorCard key={e.profile.doctorId} entry={e} busy={busy} selected={selected === e.profile.doctorId} others={openCount(e.profile.specialty)} onBook={() => book(e.profile.doctorId)} />
                  ))}
                </DoctorGrid>
              )}
            </div>
          </section>
        </div>

        {picked ? (
          <BookingPanel key={picked.profile.doctorId} entry={picked} defaultReason={asked} onClose={() => setSelected(null)} />
        ) : (
          <HowItWorks />
        )}
      </div>
    </>
  );
}
