"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, ClipboardCheck, ClipboardList, Clock, DoorOpen, FilePlus, FileText, Pencil, ShieldCheck, ShieldX, Stethoscope, Trash2, Users } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { ModeLabel } from "@/components/consult/parts";
import { useDashboardData } from "@/components/dashboard/data-provider";
import {
  Callout, confirmAction, EmptyState, panelClass, PrescriptionList, PrescriptionSummary, SearchField, SectionHeader, useFeedback,
} from "@/components/dashboard/shared";
import { PrescriptionForm } from "@/components/dashboard/prescription-form";
import { VisitSummary } from "@/components/consult/visit-summary";
import { bannerButton, Welcome, WelcomeChip } from "@/components/dashboard/welcome";
import { formatDay, isLive } from "@/lib/consult";
import { today } from "@/lib/rules";
import { cn } from "@/lib/utils";

function useDoctor() {
  const data = useDashboardData();
  return {
    ...data,
    status: data.me.status,
    registrationNo: data.me.registrationNo,
    // Only verified patients can receive prescriptions (the server sends just those).
    patients: data.users.filter((u) => u.role === "patient"),
  };
}

const STATUS_NOTE: Record<string, string> = {
  pending: "Your BMDC registration is waiting for admin review. You can issue prescriptions once it is approved.",
  rejected: "Your registration was rejected by the admin team. You cannot issue prescriptions.",
  suspended: "Your account is suspended. You cannot issue prescriptions.",
};

function VerificationNotice({ status }: { status: string }) {
  if (status === "verified") return null;
  return <Callout tone="warn" icon={Clock}>{STATUS_NOTE[status] ?? "Your account is not verified."}</Callout>;
}

const byWhen = (a: { date: string; time: string }, b: { date: string; time: string }) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);

export function DoctorOverview() {
  const d = useDoctor();
  const verified = d.status === "verified";
  const valid = d.prescriptions.filter((r) => r.validUntil >= today()).length;
  const requests = d.appointments.filter((a) => a.status === "requested").length;
  const upcoming = d.appointments.filter(isLive).sort(byWhen);
  const todayCount = upcoming.filter((a) => a.date === today()).length;
  const medicineReviews = d.pendingMedicines.length;
  const profile = d.doctorProfiles[0];
  const patientName = (id: string) => d.users.find((u) => u.id === id)?.name ?? "Patient";
  const statusText = d.status[0].toUpperCase() + d.status.slice(1);

  return (
    <div className="space-y-6">
      <Welcome
        blurb={verified ? "Answer appointment requests, consult by video or chat, and issue digital prescriptions." : "Your account is awaiting verification."}
        meta={
          <>
            <WelcomeChip>{verified ? <ShieldCheck className="size-3.5" /> : <ShieldX className="size-3.5" />} {d.registrationNo ?? "No BMDC number"} · {statusText}</WelcomeChip>
            {profile && <WelcomeChip><Stethoscope className="size-3.5" /> {profile.specialty}</WelcomeChip>}
            {profile && (
              <WelcomeChip>
                <span className={cn("size-2 rounded-full", profile.accepting ? "bg-emerald-300" : "bg-amber-300")} aria-hidden />
                {profile.accepting ? "Taking appointments" : "On leave"}
              </WelcomeChip>
            )}
          </>
        }
        actions={
          verified && (
            <>
              <Link href="/doctor/prescriptions/new" className={bannerButton.solid}><FilePlus /> New prescription</Link>
              <Link href="/doctor/appointments" className={bannerButton.ghost}><CalendarCheck /> Appointments</Link>
            </>
          )
        }
      />
      <VerificationNotice status={d.status} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Requests to answer" value={requests} icon={ClipboardList} tone="amber" href="/doctor/appointments" hint={requests ? "Waiting for you" : "All answered"} />
        <StatCard label="Upcoming visits" value={upcoming.length} icon={CalendarCheck} tone="sky" href="/doctor/appointments" hint={`${todayCount} today`} />
        <StatCard label="Prescriptions issued" value={d.prescriptions.length} icon={FileText} href="/doctor/prescriptions" hint={`${valid} still valid`} />
        <StatCard label="Patients treated" value={new Set(d.prescriptions.map((r) => r.patientId)).size} icon={Users} tone="violet" hint={`${d.patients.length} registered patients`} />
      </div>

      {requests > 0 && (
        <Callout
          icon={ClipboardList}
          title={`${requests} appointment request${requests > 1 ? "s" : ""} waiting for your answer`}
          action={<Link href="/doctor/appointments" className={buttonVariants({ size: "sm" })}>Review requests</Link>}
        >
          Approve, suggest another time or decline.
        </Callout>
      )}

      {verified && medicineReviews > 0 && (
        <Callout
          icon={ClipboardCheck}
          title={`${medicineReviews} medicine${medicineReviews > 1 ? "s are" : " is"} waiting for your review`}
          action={<Link href="/doctor/medicines" className={buttonVariants({ size: "sm", variant: "outline" })}>Review medicines</Link>}
        >
          They go live for patients only after a verified doctor approves them.
        </Callout>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="min-w-0">
          <SectionHeader title="Upcoming consultations" icon={CalendarCheck} count={upcoming.length} href="/doctor/appointments" />
          {upcoming.length === 0 ? (
            <EmptyState icon={CalendarCheck}>No approved consultations yet. Requests you approve appear here.</EmptyState>
          ) : (
            <ul className={cn(panelClass, "divide-y")}>
              {upcoming.slice(0, 6).map((a) => {
                const isToday = a.date === today();
                return (
                  <li key={a.id} className="flex items-center gap-3 px-3 py-3 sm:px-4">
                    <div className={cn("flex w-16 shrink-0 flex-col items-center rounded-lg py-1.5", isToday ? "bg-primary text-primary-foreground" : "bg-primary/10 text-primary")}>
                      <span className="text-[10px] font-semibold uppercase tracking-wide">{isToday ? "Today" : formatDay(a.date).split(" ").slice(1).join(" ")}</span>
                      <span className="text-sm font-bold tabular-nums">{a.time}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{patientName(a.patientId)}</p>
                      <p className="truncate text-xs text-muted-foreground"><ModeLabel mode={a.mode} /> · {a.reason}</p>
                    </div>
                    <Link href={`/doctor/appointments/${a.id}`} className={buttonVariants({ size: "sm", variant: isToday ? "default" : "outline" })} aria-label={`Open consultation with ${patientName(a.patientId)}`}>
                      <DoorOpen /> <span className="hidden sm:inline">Open</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="min-w-0">
          <SectionHeader title="Latest prescription" icon={FileText} href="/doctor/prescriptions" linkLabel="History" />
          {d.prescriptions[0] ? (
            <PrescriptionSummary rx={d.prescriptions[0]} party="doctor" />
          ) : (
            <EmptyState icon={FileText} action={verified && <Link href="/doctor/prescriptions/new" className={buttonVariants({ size: "sm" })}><FilePlus /> New prescription</Link>}>
              You have not issued a prescription yet.
            </EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}

export function DoctorNewPrescription({ patientId, appointmentId }: { patientId?: string; appointmentId?: string }) {
  const router = useRouter();
  const d = useDoctor();
  const verified = d.status === "verified";
  // Written from a consultation room: the prescription is linked to that appointment and patient.
  const appointment = d.appointments.find((a) => a.id === appointmentId && a.patientId === patientId);
  return (
    <>
      <PageHeader title="New prescription" description="Prescribed medicines become purchasable for the patient. Valid for 30 days." />
      <div className={appointment && verified ? "grid gap-6 xl:grid-cols-[1fr_380px]" : "space-y-4"}>
        <VerificationNotice status={d.status} />
        {verified && (
          <Card className="max-w-3xl">
            <CardContent>
              {d.patients.length === 0 ? (
                <p className="text-sm text-muted-foreground">No patients are registered yet.</p>
              ) : (
                <PrescriptionForm
                  mode="issue"
                  patients={d.patients}
                  defaultPatientId={appointment?.patientId}
                  appointmentId={appointment?.id}
                  onDone={() => router.push(appointment ? `/doctor/appointments/${appointment.id}` : "/doctor/prescriptions")}
                />
              )}
            </CardContent>
          </Card>
        )}
        {verified && appointment && <VisitSummary appointment={appointment} />}
      </div>
    </>
  );
}

export function DoctorHistory() {
  const d = useDoctor();
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const { done, node } = useFeedback();
  const verified = d.status === "verified";

  const q = query.trim().toLowerCase();
  const patientName = (id: string) => d.users.find((u) => u.id === id)?.name ?? "";
  const shown = d.prescriptions.filter(
    (r) =>
      !q ||
      [r.id, r.diagnosis, patientName(r.patientId), ...r.items.map((i) => d.medicines.find((m) => m.id === i.medicineId)?.brand ?? "")]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );

  async function revoke(id: string) {
    if (!confirmAction(`Delete prescription ${id}? The patient will no longer be able to buy Rx medicines with it.`)) return;
    await done(d.run("DELETE", `/api/prescriptions/${id}`), `Prescription ${id} deleted.`);
  }

  return (
    <>
      <PageHeader
        title="Prescription history"
        description="Every prescription you have issued. Edit or delete them while following up on a case."
        actions={verified ? <Link href="/doctor/prescriptions/new" className={buttonVariants()}><FilePlus /> New prescription</Link> : <StatusBadge status={d.status} />}
      />
      <div className="space-y-4">
        {node}
        {d.prescriptions.length > 0 && (
          <SearchField value={query} onChange={setQuery} placeholder="Search by patient, diagnosis or medicine…" label="Search prescriptions" />
        )}
        {d.prescriptions.length === 0 ? (
          <EmptyState icon={FileText}>Nothing issued yet.</EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState>No prescription matches “{query}”.</EmptyState>
        ) : (
          <PrescriptionList
            items={shown}
            party="doctor"
            actions={(rx) =>
              editing === rx.id ? null : (
                <>
                  <Button size="sm" variant="outline" disabled={!verified} onClick={() => { setEditing(rx.id); setTimeout(() => document.getElementById("edit-rx")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50); }}><Pencil /> Edit</Button>
                  <Button size="sm" variant="destructive" disabled={!verified} onClick={() => revoke(rx.id)}><Trash2 /> Delete</Button>
                </>
              )
            }
          />
        )}
        {editing && d.prescriptions.find((r) => r.id === editing) && (
          <Card id="edit-rx" className="max-w-3xl border-primary/40">
            <CardContent className="space-y-3">
              <h2 className="font-semibold">Edit {editing}</h2>
              <PrescriptionForm
                key={editing}
                mode="edit"
                rx={d.prescriptions.find((r) => r.id === editing)!}
                onDone={() => { setEditing(null); }}
                onCancel={() => setEditing(null)}
              />
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
