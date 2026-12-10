"use client";

import { useState, type FormEvent } from "react";
import { Check, ClipboardList, Download, Eye, LoaderCircle, Paperclip, Plus, Trash2, Upload } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { confirmAction, Notice, selectClass } from "@/components/dashboard/shared";
import { canPrescribe, canUpload, needsUpload, REPORT_STATUS_LABEL, reportStatus, reportTitle, REVIEW_STATUSES, type RoomData } from "@/lib/consult";
import { cn } from "@/lib/utils";
import type { MedicalReport, ReportStatus } from "@/lib/types";

/** Calls the reports API of this appointment and reloads the room. Answers with the error, or null. */
export type SaveReport = (method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown) => Promise<string | null>;

const MAX_BYTES = 3 * 1024 * 1024;
const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

type ChosenFile = { ok: true; fileName: string; fileData: string } | { ok: false; error: string };

/** Reads the chosen photo/PDF into a data URL; the server checks its type and size again. */
function readFile(file: File): Promise<ChosenFile> {
  if (!FILE_TYPES.includes(file.type)) return Promise.resolve({ ok: false, error: "Attach a JPEG, PNG, WebP photo or a PDF." });
  if (file.size > MAX_BYTES) return Promise.resolve({ ok: false, error: "The file is larger than 3 MB." });
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ ok: true, fileName: file.name, fileData: String(reader.result) });
    reader.onerror = () => resolve({ ok: false, error: "The file could not be read." });
    reader.readAsDataURL(file);
  });
}

const TONE: Record<ReportStatus, string> = {
  requested: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  uploaded: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  reviewing: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  checked: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  reupload: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

export function ReportBadge({ report }: { report: MedicalReport }) {
  const status = reportStatus(report);
  return <Badge variant="secondary" className={TONE[status]}>{REPORT_STATUS_LABEL[status]}</Badge>;
}

/** How many steps of the lifecycle are behind a report. A new copy starts over at "Uploaded". */
const STEPS_DONE: Record<ReportStatus, number> = { requested: 1, reupload: 1, uploaded: 2, reviewing: 3, checked: 4 };

function ReportSteps({ report }: { report: MedicalReport }) {
  const all = ["Assigned", "Uploaded", "In review", "Doctor checked"];
  // A report the patient attached on their own was never assigned.
  const skip = report.testName ? 0 : 1;
  const done = STEPS_DONE[reportStatus(report)] - skip;
  return (
    <ol className="grid auto-cols-fr grid-flow-col gap-1.5" aria-label="Report progress">
      {all.slice(skip).map((label, i) => (
        <li key={label} aria-current={i === done - 1 ? "step" : undefined}>
          <span className={cn("block h-1 rounded-full", i < done ? "bg-primary" : "bg-foreground/10")} />
          <span className={cn("mt-1 block text-[11px] leading-tight", i < done ? "font-medium" : "text-muted-foreground")}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

const fileUrl = (r: MedicalReport) => `/api/appointments/${r.appointmentId}/reports/${r.id}`;

const linkClass = cn(buttonVariants({ size: "sm", variant: "outline" }));

/** View and download buttons. Nothing is shown for sample reports, which have no stored file. */
export function ReportFileButtons({ report }: { report: MedicalReport }) {
  if (!report.fileType) return null;
  const name = reportTitle(report);
  return (
    <>
      <a href={fileUrl(report)} target="_blank" rel="noopener noreferrer" className={linkClass} aria-label={`View ${name}`}><Eye /> View</a>
      <a href={`${fileUrl(report)}?download=1`} download className={linkClass} aria-label={`Download ${name}`}><Download /> Download</a>
    </>
  );
}

/** A button that opens the file picker. */
function UploadButton({ label, busy, quiet, onFile }: { label: string; busy: boolean; quiet?: boolean; onFile: (file: File) => void }) {
  return (
    <label className={cn(buttonVariants({ size: "sm", variant: quiet ? "outline" : "default" }), "cursor-pointer focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50", busy && "pointer-events-none opacity-60")}>
      {busy ? <LoaderCircle className="animate-spin" /> : <Upload />} {busy ? "Uploading…" : label}
      <input
        type="file"
        accept={FILE_TYPES.join(",")}
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared so the same file can be picked again after an error.
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

const REVIEW_LABEL: Partial<Record<ReportStatus, string>> = { reviewing: "In review", checked: "Doctor checked", reupload: "Ask to upload again" };

/** The doctor's status control of one uploaded report. */
function ReviewForm({ report, save }: { report: MedicalReport; save: SaveReport }) {
  const current = reportStatus(report);
  const [status, setStatus] = useState<ReportStatus>(current === "uploaded" ? "reviewing" : current === "reviewing" ? "checked" : current);
  const [note, setNote] = useState(report.doctorNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unchanged = status === current && note.trim() === (report.doctorNote ?? "");

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const err = await save("PATCH", `/${report.id}`, { status, doctorNote: note });
    setBusy(false);
    setError(err);
  }

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg bg-muted/50 p-2.5" noValidate>
      <div className="grid gap-2 sm:grid-cols-[11rem_1fr_auto]">
        <select className={cn(selectClass, "h-9")} value={status} onChange={(e) => setStatus(e.target.value as ReportStatus)} aria-label={`Status of ${reportTitle(report)}`}>
          {REVIEW_STATUSES.map((s) => <option key={s} value={s}>{REVIEW_LABEL[s]}</option>)}
        </select>
        <Input className="h-9 bg-background" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder={status === "reupload" ? "Why is a new copy needed?" : "Note for the patient (optional)"} aria-label="Note for the patient" />
        <Button type="submit" className="h-9" disabled={busy || unchanged}><Check /> {busy ? "Saving…" : "Update status"}</Button>
      </div>
      {error && <Notice kind="err">{error}</Notice>}
    </form>
  );
}

function ReportRow({ report, isDoctor, closed, save }: { report: MedicalReport; isDoctor: boolean; closed: boolean; save: SaveReport }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = reportStatus(report);
  const name = reportTitle(report);
  const canRemove = isDoctor ? status === "requested" : !report.testName && canUpload(report);

  async function upload(file: File) {
    const chosen = await readFile(file);
    if (!chosen.ok) return setError(chosen.error);
    setBusy(true);
    setError(await save("PATCH", `/${report.id}`, { fileName: chosen.fileName, fileData: chosen.fileData }));
    setBusy(false);
  }

  async function remove() {
    if (!confirmAction(isDoctor ? `Take back the request for ${name}?` : `Remove ${name}?`)) return;
    setError(await save("DELETE", `/${report.id}`));
  }

  return (
    <li className="space-y-3 rounded-xl border p-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold [overflow-wrap:anywhere]">{name}</p>
          <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
            {report.testName ? `Assigned ${report.requestedAt ?? ""}` : "Attached by the patient"}
            {report.uploadedAt && ` · Uploaded ${report.uploadedAt}`}
            {report.checkedAt && ` · Checked ${report.checkedAt}`}
          </p>
        </div>
        <ReportBadge report={report} />
      </div>

      <ReportSteps report={report} />

      {report.instructions && <p className="text-muted-foreground"><span className="font-medium text-foreground">Instructions:</span> {report.instructions}</p>}
      {report.testName && report.fileName && <p className="flex items-center gap-1.5 text-muted-foreground"><Paperclip className="size-3.5 shrink-0" /> <span className="min-w-0 truncate">{report.fileName}</span></p>}
      {report.note && <p className="text-muted-foreground"><span className="font-medium text-foreground">{isDoctor ? "Patient" : "Your note"}:</span> {report.note}</p>}
      {!isDoctor && report.doctorNote && (
        <p className={cn("rounded-lg border-l-2 bg-muted/50 px-3 py-2", status === "reupload" ? "border-destructive" : "border-primary")}>Doctor: {report.doctorNote}</p>
      )}

      {(report.fileType || canRemove || (!isDoctor && canUpload(report))) && (
        <div className="flex flex-wrap items-center gap-2">
          {!isDoctor && !closed && canUpload(report) && (
            <UploadButton busy={busy} quiet={!needsUpload(report)} label={status === "requested" ? "Upload report" : status === "reupload" ? "Upload again" : "Replace file"} onFile={upload} />
          )}
          <ReportFileButtons report={report} />
          {canRemove && !closed && (
            <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground" onClick={remove} aria-label={isDoctor ? `Take back ${name}` : `Remove ${name}`}><Trash2 /> {isDoctor ? "Take back" : "Remove"}</Button>
          )}
        </div>
      )}
      {error && <Notice kind="err">{error}</Notice>}
      {/* A new status starts the form over. */}
      {isDoctor && !closed && status !== "requested" && <ReviewForm key={`${status}:${report.doctorNote ?? ""}`} report={report} save={save} />}
    </li>
  );
}

/** The doctor picks tests; each one then waits on the patient's side. */
function AssignTests({ hints, reports, save }: { hints: string[]; reports: MedicalReport[]; save: SaveReport }) {
  const [extra, setExtra] = useState<string[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  // A test the patient still has to upload cannot be assigned twice.
  const options = [...hints, ...extra].filter((t) => !reports.some((r) => r.testName && same(r.testName, t) && needsUpload(r)));
  const chosen = picked.filter((t) => options.includes(t));
  const typed = custom.trim();
  const tests = typed && !chosen.some((t) => same(t, typed)) ? [...chosen, typed] : chosen;

  const toggle = (test: string) => setPicked((p) => (p.includes(test) ? p.filter((t) => t !== test) : [...p, test]));

  function addCustom() {
    if (!typed) return;
    const known = options.find((t) => same(t, typed));
    if (!known) setExtra((x) => [...x, typed]);
    const test = known ?? typed;
    setPicked((p) => (p.includes(test) ? p : [...p, test]));
    setCustom("");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const err = await save("POST", "", { tests, instructions });
    setBusy(false);
    setError(err);
    if (err) return;
    setExtra([]);
    setPicked([]);
    setCustom("");
    setInstructions("");
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl border bg-muted/30 p-3.5" noValidate>
      <p className="flex items-center gap-2 font-semibold"><ClipboardList className="size-4 text-primary" /> Assign tests</p>
      {options.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {options.map((t) => {
            const on = picked.includes(t);
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(t)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  on ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
                )}
              >
                {on ? <Check className="size-3.5" /> : <Plus className="size-3.5" />} {t}
              </button>
            );
          })}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          className="h-9 bg-background"
          value={custom}
          maxLength={80}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
          placeholder="Another test, e.g. HbA1c"
          aria-label="Another test"
        />
        <Button type="button" variant="outline" className="h-9" disabled={!typed} onClick={addCustom}><Plus /> Add</Button>
      </div>
      <Input className="h-9 bg-background" value={instructions} maxLength={300} onChange={(e) => setInstructions(e.target.value)} placeholder="Instructions, e.g. fasting for 10 hours (optional)" aria-label="Instructions for the patient" />
      {error && <Notice kind="err">{error}</Notice>}
      <Button type="submit" className="h-9" disabled={busy || tests.length === 0}><ClipboardList /> {busy ? "Assigning…" : tests.length > 1 ? `Assign ${tests.length} tests` : "Assign test"}</Button>
    </form>
  );
}

/** The patient attaches a report the doctor did not ask for. */
function AttachReport({ save }: { save: SaveReport }) {
  const [file, setFile] = useState<{ fileName: string; fileData: string } | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // New key = empty file input after a successful upload.
  const [formKey, setFormKey] = useState(0);

  async function pick(chosen: File | undefined) {
    setFile(null);
    setError(null);
    if (!chosen) return;
    const read = await readFile(chosen);
    if (read.ok) setFile({ fileName: read.fileName, fileData: read.fileData });
    else setError(read.error);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return setError("Choose a file first.");
    setBusy(true);
    const err = await save("POST", "", { ...file, note });
    setBusy(false);
    setError(err);
    if (err) return;
    setFile(null);
    setNote("");
    setFormKey((k) => k + 1);
  }

  return (
    <form key={formKey} onSubmit={submit} className="space-y-2 rounded-xl border bg-muted/30 p-3.5" noValidate>
      <Label htmlFor="extra-report" className="font-semibold">Attach another report</Label>
      <Input id="extra-report" type="file" accept={FILE_TYPES.join(",")} className="h-10 bg-background pt-1.5" onChange={(e) => pick(e.target.files?.[0])} />
      <div className="flex gap-2">
        <Input className="h-9 bg-background" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="Note, e.g. done last week (optional)" aria-label="Note" />
        <Button type="submit" variant="outline" className="h-9" disabled={busy}><Paperclip /> {busy ? "Uploading…" : "Attach"}</Button>
      </div>
      {error && <Notice kind="err">{error}</Notice>}
    </form>
  );
}

/**
 * The test reports of one consultation. The doctor assigns tests and moves each report through its
 * lifecycle; the patient uploads the files.
 */
export function ReportsDialog({ open, onOpenChange, room, isDoctor, hints, save }: {
  open: boolean; onOpenChange: (open: boolean) => void; room: RoomData; isDoctor: boolean; hints: string[]; save: SaveReport;
}) {
  const { appointment, reports } = room;
  const closed = appointment.status === "declined" || appointment.status === "cancelled";
  return (
    // A stray click outside must not throw away a half-filled form.
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DialogContent className="dashboard-ui max-w-2xl">
        <DialogHeader><DialogTitle>Test reports</DialogTitle></DialogHeader>
        <DialogBody className="space-y-4">
          {reports.length === 0 ? (
            <p className="py-4 text-center text-muted-foreground">{isDoctor ? "No tests assigned and no reports attached yet." : "Your doctor has not assigned a test yet."}</p>
          ) : (
            <ul className="space-y-3">
              {reports.map((r) => <ReportRow key={r.id} report={r} isDoctor={isDoctor} closed={closed} save={save} />)}
            </ul>
          )}
          {isDoctor && canPrescribe(appointment) && <AssignTests hints={hints} reports={reports} save={save} />}
          {!isDoctor && !closed && (
            <>
              <AttachReport save={save} />
              <p className="text-xs text-muted-foreground">JPEG, PNG, WebP or PDF, up to 3 MB. Only you and your doctor can open it.</p>
            </>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
