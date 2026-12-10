"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, FilePlus, FileText, ShoppingCart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ReportBadge, ReportFileButtons } from "@/components/consult/reports-dialog";
import { useDashboardData } from "@/components/dashboard/data-provider";
import { PrescriptionForm } from "@/components/dashboard/prescription-form";
import { Notice } from "@/components/dashboard/shared";
import { MedicineThumb } from "@/components/medicine/medicine-thumb";
import { canPrescribe, reportTitle, type RoomData } from "@/lib/consult";
import type { Prescription } from "@/lib/types";

function PrescriptionItem({ rx, ordered }: { rx: Prescription; ordered: boolean }) {
  const { medicines } = useDashboardData();
  return (
    <li className="space-y-3 rounded-xl border p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{rx.diagnosis || "Prescription"}</p>
          <p className="text-xs text-muted-foreground">{rx.id} · Issued {rx.issuedAt} · Valid until {rx.validUntil}</p>
        </div>
        {ordered && <Badge variant="secondary">Ordered</Badge>}
      </div>
      <ul className="space-y-2.5">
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
    </li>
  );
}

/** Mounted each time the pop-up opens, so it always starts on the right view. */
function Panel({ room, isDoctor, onIssued }: { room: RoomData; isDoctor: boolean; onIssued: () => Promise<void> }) {
  const { me, users } = useDashboardData();
  const { appointment: a, prescriptions, reports, ordered } = room;
  const canWrite = isDoctor && me.status === "verified" && canPrescribe(a);
  const [writing, setWriting] = useState(canWrite && prescriptions.length === 0);
  const [issued, setIssued] = useState(false);

  if (writing) {
    const files = reports.filter((r) => r.fileName);
    return (
      <DialogBody className="space-y-5">
        {prescriptions.length > 0 && <Button variant="ghost" size="sm" onClick={() => setWriting(false)}><ArrowLeft /> Back to prescriptions</Button>}
        {files.length > 0 && (
          <div className="space-y-2">
            <p className="font-medium">Test reports of this visit</p>
            <ul className="divide-y rounded-xl border">
              {files.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-2 p-2.5">
                  <span className="min-w-32 flex-1 truncate">{reportTitle(r)}</span>
                  <ReportBadge report={r} />
                  <ReportFileButtons report={r} />
                </li>
              ))}
            </ul>
          </div>
        )}
        <PrescriptionForm
          mode="issue"
          patients={users.filter((u) => u.id === a.patientId)}
          defaultPatientId={a.patientId}
          appointmentId={a.id}
          onDone={async () => {
            await onIssued();
            setIssued(true);
            setWriting(false);
          }}
        />
      </DialogBody>
    );
  }

  return (
    <DialogBody className="space-y-4">
      {issued && <Notice kind="ok">Prescription issued. The patient sees it here and in My prescriptions.</Notice>}
      {prescriptions.length === 0 ? (
        <p className="py-4 text-center text-muted-foreground">
          {!isDoctor ? "Your doctor will add a digital prescription here after the consultation."
            : me.status !== "verified" ? "You can write prescriptions once an admin has verified your registration."
            : canWrite ? "No prescription written for this visit yet."
            : "You can write a prescription once the appointment is approved."}
        </p>
      ) : (
        <ul className="space-y-3">{prescriptions.map((rx) => <PrescriptionItem key={rx.id} rx={rx} ordered={ordered} />)}</ul>
      )}
      {canWrite && (
        <Button variant={prescriptions.length ? "outline" : "default"} className="h-10 w-full" onClick={() => { setIssued(false); setWriting(true); }}>
          <FilePlus /> {prescriptions.length ? "Write another prescription" : "Write prescription"}
        </Button>
      )}
      {!isDoctor && prescriptions.length > 0 && (
        <Link href="/patient/prescriptions" className={buttonVariants({ variant: ordered ? "outline" : "default", className: "h-10 w-full" })}>
          {ordered ? <><FileText /> Open My prescriptions</> : <><ShoppingCart /> Order from My prescriptions</>}
        </Link>
      )}
    </DialogBody>
  );
}

/** The prescriptions of one consultation. The doctor writes them here without leaving the room (or the call). */
export function PrescriptionDialog({ open, onOpenChange, room, isDoctor, onIssued }: {
  open: boolean; onOpenChange: (open: boolean) => void; room: RoomData; isDoctor: boolean; onIssued: () => Promise<void>;
}) {
  return (
    // A stray click outside must not throw away a half-written prescription.
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DialogContent className="dashboard-ui max-w-2xl">
        <DialogHeader><DialogTitle>Prescription</DialogTitle></DialogHeader>
        <Panel room={room} isDoctor={isDoctor} onIssued={onIssued} />
      </DialogContent>
    </Dialog>
  );
}
