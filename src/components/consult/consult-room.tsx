"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, CalendarClock, Check, FileText, LoaderCircle, MessageSquare, Minus, Pill, Send, Stethoscope, Video } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { PrescriptionDialog } from "@/components/consult/prescription-dialog";
import { ReportsDialog, type SaveReport } from "@/components/consult/reports-dialog";
import { DemoVideoCall } from "@/components/consult/video-call";
import { useDashboardData } from "@/components/dashboard/data-provider";
import { useDecision } from "@/components/dashboard/decision-dialog";
import { Callout, confirmAction, Notice, useFeedback } from "@/components/dashboard/shared";
import { api } from "@/lib/api";
import { careSteps, formatDay, isLive, MODE_LABEL, needsUpload, reportStatus, reportTitle, type RoomData } from "@/lib/consult";
import { isPrescriptionValid } from "@/lib/rules";
import { SPECIALTIES } from "@/lib/specialties";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/lib/types";

const POLL_MS = 3000;

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const dayOf = (iso: string) => new Date(iso).toLocaleDateString([], { day: "numeric", month: "short" });

/** The five steps of one consultation, as a tracker. A list on phones, a row on wider screens. */
function CareJourney({ room }: { room: RoomData }) {
  return (
    <Card>
      <CardContent>
        <ol className="grid gap-3 sm:grid-cols-5 sm:gap-2" aria-label="Consultation progress">
          {careSteps(room).map(({ label, state, detail }, i) => (
            <li key={label} className="flex items-center gap-3 sm:flex-col sm:gap-1.5 sm:text-center" aria-current={state === "current" ? "step" : undefined}>
              <span className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                state === "done" ? "border-primary bg-primary text-primary-foreground" : state === "current" ? "border-primary text-primary" : "text-muted-foreground",
                state === "skipped" && "border-dashed",
              )}>
                {state === "done" ? <Check className="size-4" aria-label="Done" /> : state === "skipped" ? <Minus className="size-4" aria-hidden /> : i + 1}
              </span>
              <span className="text-xs leading-tight">
                <span className={cn("block", state === "done" || state === "current" ? "font-medium" : "text-muted-foreground")}>{label}</span>
                {detail && <span className={cn("mt-1 block", state === "current" ? "text-primary" : "text-muted-foreground")}>{detail}</span>}
              </span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

function ChatPanel({ messages, meId, open, onSend }: { messages: ChatMessage[]; meId: string; open: boolean; onSend: (text: string) => Promise<string | null> }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
  }, [messages.length]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (sending || !text.trim()) return;
    setSending(true);
    const err = await onSend(text);
    setSending(false);
    setError(err);
    if (!err) setText("");
  }

  return (
    <div className="space-y-3">
      <div ref={box} className="h-80 space-y-2 overflow-y-auto rounded-xl border bg-muted/30 p-3" aria-live="polite" aria-label="Messages">
        {messages.length === 0 && <p className="py-10 text-center text-sm text-muted-foreground">No messages yet.{open ? " Say hello." : ""}</p>}
        {messages.map((m, i) => {
          const mine = m.senderId === meId;
          const newDay = i === 0 || dayOf(messages[i - 1].createdAt) !== dayOf(m.createdAt);
          return (
            <div key={m.id}>
              {newDay && <p className="py-1 text-center text-xs text-muted-foreground">{dayOf(m.createdAt)}</p>}
              <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[min(80%,36rem)] rounded-2xl px-3 py-2 text-sm", mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm border bg-background")}>
                  <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  <p className={cn("mt-0.5 text-[11px]", mine ? "text-primary-foreground/70" : "text-muted-foreground")}>{timeOf(m.createdAt)}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {error && <Notice kind="err">{error}</Notice>}
      <form onSubmit={submit} className="flex gap-2" aria-busy={sending}>
        {/* readOnly, not disabled, while sending: the box keeps focus for the next message. */}
        <Input className="h-10" value={text} readOnly={sending} onChange={(e) => setText(e.target.value)} maxLength={1000} disabled={!open} placeholder={open ? "Type a message…" : "Chat is closed"} aria-label="Message" />
        <Button type="submit" className="h-10" disabled={!open || sending || !text.trim()}>
          {sending ? <LoaderCircle className="animate-spin" /> : <Send />} <span className="hidden sm:inline">{sending ? "Sending…" : "Send"}</span>
        </Button>
      </form>
    </div>
  );
}

/** Opens one of the room's pop-ups. `todo` = how many items wait for this person; it replaces the total. */
function RoomButton({ icon: Icon, label, total, todo, todoLabel, onClick }: { icon: LucideIcon; label: string; total: number; todo: number; todoLabel: string; onClick: () => void }) {
  return (
    <Button variant="outline" className="h-9 px-3" onClick={onClick} aria-haspopup="dialog">
      <Icon className="text-primary" /> {label}
      {total > 0 && (
        <span className={cn("rounded-full px-1.5 py-0.5 text-xs leading-none font-semibold tabular-nums", todo > 0 ? "bg-amber-500 text-amber-950" : "bg-primary/10 text-primary")}>
          {todo || total}{todo > 0 && <span className="sr-only"> {todoLabel}</span>}
        </span>
      )}
    </Button>
  );
}

export function ConsultRoom({ id }: { id: string }) {
  const { me, users, doctorProfiles, run } = useDashboardData();
  const { show, node } = useFeedback();
  const report = useDecision();
  const [room, setRoom] = useState<RoomData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"chat" | "video" | null>(null);
  const [dialog, setDialog] = useState<"reports" | "prescription" | null>(null);

  // Number of the newest load that was sent, and of the newest one on screen.
  const sent = useRef(0);
  const shown = useRef(0);

  const load = useCallback(async () => {
    const call = ++sent.current;
    const r = await api<RoomData>("GET", `/api/appointments/${id}`);
    // A slow answer must not put an older state back on screen.
    if (call < shown.current) return;
    shown.current = call;
    if (r.ok) {
      setRoom(r.data);
      setError(null);
    } else {
      setError(r.error);
    }
  }, [id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = setInterval(refresh, POLL_MS);
    // Coming back to the tab shows what the other person did meanwhile, at once.
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  if (!room) {
    return error ? <Notice kind="err">{error}</Notice> : (
      <div className="flex justify-center py-24"><div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" role="status" aria-label="Loading" /></div>
    );
  }

  const a = room.appointment;
  const isDoctor = me.role === "doctor";
  const base = isDoctor ? "/doctor/appointments" : "/patient/appointments";
  const other = users.find((u) => u.id === (isDoctor ? a.patientId : a.doctorId))?.name ?? (isDoctor ? "Patient" : "Doctor");
  const profile = doctorProfiles.find((p) => p.doctorId === a.doctorId);
  const hints = SPECIALTIES.find((s) => s.name === profile?.specialty)?.reports ?? [];
  const live = isLive(a);
  const closed = a.status === "declined" || a.status === "cancelled";
  const view = tab ?? a.mode;

  /** Status changes also refresh the dashboard lists. */
  async function patch(body: object, okText?: string) {
    const r = await run("PATCH", `/api/appointments/${id}`, body);
    if (r.ok) {
      await load();
      if (okText) show("ok", okText);
    } else {
      show("err", r.error);
    }
    return r;
  }

  async function approve() {
    const r = await report(run("PATCH", `/api/appointments/${id}`, { action: "approve" }), { loading: "Approving appointment…", success: "Appointment approved." });
    if (r.ok) await load();
  }

  async function sendMessage(text: string) {
    const r = await api("POST", `/api/appointments/${id}/messages`, { text });
    if (r.ok) await load();
    return r.ok ? null : r.error;
  }

  const saveReport: SaveReport = async (method, path, body) => {
    const r = await api(method, `/api/appointments/${id}/reports${path}`, body);
    if (r.ok) await load();
    return r.ok ? null : r.error;
  };

  // What waits for this person: files to upload (patient), or files to read (doctor).
  const waiting = closed ? [] : room.reports.filter((r) => (isDoctor ? reportStatus(r) === "uploaded" || r.status === "reviewing" : needsUpload(r)));
  const waitingNames = waiting.map(reportTitle).join(", ");
  const plural = waiting.length === 1 ? "" : "s";
  const toOrder = isDoctor || room.ordered ? 0 : room.prescriptions.filter(isPrescriptionValid).length;

  return (
    <>
      <PageHeader
        title={`Consultation with ${other}`}
        description={`${formatDay(a.date)} at ${a.time} · ${MODE_LABEL[a.mode]} · ${a.reason}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={a.status} />
            {isDoctor && live && (
              <Button variant="outline" onClick={() => confirmAction("Mark this consultation as completed? Chat and video will close.") && patch({ action: "complete" }, "Consultation completed.")}>
                <Check /> Mark completed
              </Button>
            )}
            <Link href={base} className={buttonVariants({ variant: "outline" })}><ArrowLeft /> Appointments</Link>
          </div>
        }
      />
      <div className="space-y-6">
        <CareJourney room={room} />
        {node}
        {(a.doctorNote || a.previous) && (
          <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:gap-5">
            {a.doctorNote && <p className="min-w-0 rounded-lg border-l-2 border-primary bg-muted/50 px-3 py-2 [overflow-wrap:anywhere]">{isDoctor ? "Your note" : "Doctor"}: {a.doctorNote}</p>}
            {a.previous && <p className="flex shrink-0 items-center gap-2 text-muted-foreground"><CalendarClock className="size-4 shrink-0" /> This visit was moved from {formatDay(a.previous.date)}, {a.previous.time}.</p>}
          </div>
        )}

        {waiting.length > 0 && (
          <Callout
            tone={isDoctor ? "info" : "warn"}
            icon={FileText}
            title={isDoctor ? `${waiting.length} test report${plural} to check` : `Your doctor is waiting for ${waiting.length} test report${plural}`}
            action={<Button onClick={() => setDialog("reports")}>{isDoctor ? "Review" : "Upload now"}</Button>}
          >
            {waitingNames}
          </Callout>
        )}

        <Card>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button className="h-9 px-3" variant={view === "chat" ? "default" : "outline"} onClick={() => setTab("chat")}><MessageSquare /> Chat</Button>
              <Button className="h-9 px-3" variant={view === "video" ? "default" : "outline"} onClick={() => setTab("video")}>
                <Video /> Video call {a.callActive && <span className="size-2 animate-pulse rounded-full bg-emerald-500" aria-label="Call in progress" />}
              </Button>
              <div className="flex flex-wrap gap-2 sm:ml-auto">
                <RoomButton icon={FileText} label="Test reports" total={room.reports.length} todo={waiting.length} todoLabel={isDoctor ? "to check" : "to upload"} onClick={() => setDialog("reports")} />
                <RoomButton icon={Pill} label="Prescription" total={room.prescriptions.length} todo={toOrder} todoLabel="to order" onClick={() => setDialog("prescription")} />
              </div>
            </div>

            {!live && (
              <div className="space-y-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                {a.status === "requested" && <p>{isDoctor ? "Approve this request to open chat and video." : "Chat and video open after the doctor approves your request. You can attach test reports now."}</p>}
                {a.status === "completed" && <p>This consultation is completed. The chat history stays here for your records.</p>}
                {closed && <p>This appointment is {a.status}.</p>}
                {a.status === "requested" && isDoctor && (
                  <Button size="sm" onClick={approve}><Check /> Approve now</Button>
                )}
                {closed && !isDoctor && profile && (
                  <Link href={`/patient/doctors?specialty=${encodeURIComponent(profile.specialty)}`} className={buttonVariants({ size: "sm" })}><Stethoscope /> Book another {profile.specialty} doctor</Link>
                )}
              </div>
            )}

            {/* Both stay mounted so a running call survives a switch to the chat tab. */}
            {(live || a.status === "completed") && (
              <div className={view === "chat" || !live ? "" : "hidden"}>
                <ChatPanel messages={room.messages} meId={me.id} open={live} onSend={sendMessage} />
              </div>
            )}
            {live && (
              <div className={view === "video" ? "" : "hidden"}>
                <DemoVideoCall
                  otherName={other}
                  active={Boolean(a.callActive)}
                  onStart={async () => { await patch({ action: "start-call" }); }}
                  onEnd={async () => { await patch({ action: "end-call" }); }}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <ReportsDialog open={dialog === "reports"} onOpenChange={(open) => setDialog(open ? "reports" : null)} room={room} isDoctor={isDoctor} hints={hints} save={saveReport} />
      <PrescriptionDialog open={dialog === "prescription"} onOpenChange={(open) => setDialog(open ? "prescription" : null)} room={room} isDoctor={isDoctor} onIssued={load} />
    </>
  );
}
