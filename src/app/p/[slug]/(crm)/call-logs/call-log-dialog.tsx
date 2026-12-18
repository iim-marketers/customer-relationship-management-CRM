"use client";

import { FileAudioIcon, Loader2Icon, UploadIcon, XIcon } from "lucide-react";
import { storageError } from "@/lib/errors";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createCallLog } from "@/app/p/[slug]/(crm)/actions";
import { DateTimePicker } from "@/components/crm/date-time-picker";
import { BranchField, Field, SelectField, TextAreaField, TextField } from "@/components/crm/fields";
import { onSubmitForm, useAction } from "@/components/crm/use-action";
import { SubmitButton } from "@/components/submit-button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ClientLookups } from "@/lib/project";
import { RECORDINGS_BUCKET } from "@/lib/recordings";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Recording = { path: string; name: string; size: number };

const snapshot = (form: HTMLFormElement) =>
  JSON.stringify([...new FormData(form)].filter(([, v]) => v !== ""));

export type RepeatCallDefaults = {
  phone: string;
  contact_name: string | null;
  handled_by: string | null;
  branch_id: string | null;
};

export type LeadCallDefaults = {
  id: string;
  name: string;
  phone: string | null;
  branch_id: string | null;
};

export function CallLogDialog({
  slug,
  projectId,
  lookups,
  tz,
  defaultWhen,
  repeat,
  lead,
  trigger,
  open: openProp,
  onOpenChange: onOpenChangeProp,
  onLogged,
}: {
  slug: string;
  projectId: string;
  lookups: ClientLookups;
  tz: string;
  defaultWhen: string;
  repeat?: RepeatCallDefaults;
  lead?: LeadCallDefaults;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onLogged?: (withFollowUp: boolean) => void;
}) {
  const router = useRouter();
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const [recording, setRecording] = useState<Recording | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const dirtyRef = useRef<() => boolean>(() => false);
  const { pending, run } = useAction();

  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next);
    onOpenChangeProp?.(next);
  };

  const discard = (r: Recording | null) => {
    if (r) createClient().storage.from(RECORDINGS_BUCKET).remove([r.path]);
  };

  const replaceRecording = (next: Recording | null) => {
    discard(recording);
    setRecording(next);
  };

  const onOpenChange = (next: boolean) => {
    if (next) setOpen(true);
    else if (dirtyRef.current()) setConfirming(true);
    else discardAndClose();
  };

  const discardAndClose = () => {
    replaceRecording(null);
    setConfirming(false);
    setOpen(false);
  };

  const phone = repeat?.phone ?? lead?.phone ?? undefined;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{repeat ? "Log another call" : "Log call"}</DialogTitle>
            <DialogDescription>
              {repeat
                ? `Adds a new entry to ${repeat.contact_name || repeat.phone}'s call history.`
                : lead
                  ? `${lead.name} is now marked as contacted. Log the call to keep their history complete.`
                  : "Calls are linked automatically to a lead or record with the same phone number."}
            </DialogDescription>
          </DialogHeader>
          <CallLogForm
            lookups={lookups}
            tz={tz}
            defaultWhen={defaultWhen}
            phone={phone}
            contactName={repeat?.contact_name ?? lead?.name ?? undefined}
            handledBy={repeat?.handled_by ?? undefined}
            branchId={repeat?.branch_id ?? lead?.branch_id ?? lookups.soleBranchId}
            leadId={lead?.id}
            dirtyRef={dirtyRef}
            recordingField={(className) => (
              <RecordingField
                className={className}
                projectId={projectId}
                value={recording}
                uploading={uploading}
                onUploading={setUploading}
                onChange={replaceRecording}
              />
            )}
            onAnsweredChange={(answered) => {
              if (!answered) replaceRecording(null);
            }}
            pending={pending || uploading}
            pendingText={uploading ? "Uploading…" : "Logging call…"}
            onSubmit={(fd) =>
              run(
                () => createCallLog(slug, fd),
                (r) => {
                  setRecording(null);
                  setOpen(false);
                  onLogged?.(!!fd.get("next_follow_up_at"));
                  if (repeat && r.data?.id) router.replace(`/p/${slug}/call-logs/${r.data.id}`);
                },
              )
            }
          />
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard this call log?</AlertDialogTitle>
            <AlertDialogDescription>
              {lead
                ? `The call with ${lead.name} won't be logged, and anything you've entered will be lost.`
                : "Anything you've entered will be lost."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={discardAndClose}>
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function CallLogForm({
  lookups,
  tz,
  defaultWhen,
  phone,
  contactName,
  handledBy,
  branchId,
  leadId,
  dirtyRef,
  recordingField,
  onAnsweredChange,
  pending,
  pendingText,
  onSubmit,
}: {
  lookups: ClientLookups;
  tz: string;
  defaultWhen: string;
  phone?: string;
  contactName?: string;
  handledBy?: string;
  branchId: string | null;
  leadId?: string;
  dirtyRef: React.RefObject<() => boolean>;
  recordingField: (className?: string) => React.ReactNode;
  onAnsweredChange: (answered: boolean) => void;
  pending: boolean;
  pendingText: string;
  onSubmit: (fd: FormData) => void;
}) {
  const [answered, setAnswered] = useState(false);
  const [followUp, setFollowUp] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const initial = snapshot(form);
    dirtyRef.current = () => snapshot(form) !== initial;
    return () => {
      dirtyRef.current = () => false;
    };
  }, [dirtyRef]);

  return (
    <form ref={formRef} onSubmit={onSubmitForm(onSubmit)} className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2">
      {leadId && <input type="hidden" name="lead_id" value={leadId} />}
      <TextField
        label="Phone"
        name="phone"
        type="tel"
        required
        placeholder="e.g., 9876543210"
        defaultValue={phone}
        readOnly={!!phone}
        className={phone ? "[&_input]:bg-muted/50 [&_input]:text-muted-foreground" : undefined}
      />
      <TextField label="Contact name" name="contact_name" placeholder="e.g., John Doe" defaultValue={contactName} />
      <SelectField
        label="Type"
        name="direction"
        required
        options={[
          { value: "incoming", label: "Incoming" },
          { value: "outgoing", label: "Outgoing" },
        ]}
      />
      <SelectField
        label="Status"
        name="status"
        required
        options={[
          { value: "answered", label: "Answered" },
          { value: "missed", label: "Missed" },
          { value: "busy", label: "Busy" },
          { value: "failed", label: "Failed" },
        ]}
        onValueChange={(v) => {
          setAnswered(v === "answered");
          onAnsweredChange(v === "answered");
        }}
      />
      <Field label="Duration">
        <div className="flex items-center gap-2">
          <Input name="minutes" type="number" min={0} placeholder="0" aria-label="Minutes" />
          <span className="text-sm text-muted-foreground">m</span>
          <Input name="seconds" type="number" min={0} max={59} placeholder="0" aria-label="Seconds" />
          <span className="text-sm text-muted-foreground">s</span>
        </div>
      </Field>
      <Field label="Called at" required>
        <DateTimePicker name="called_at" required defaultValue={defaultWhen} presets={false} />
      </Field>
      <TextField
        label="Handled by"
        name="handled_by"
        placeholder="Agent name or number"
        defaultValue={handledBy}
        className={!lookups.multiBranch && !answered ? "sm:col-span-2" : undefined}
      />
      <BranchField lookups={lookups} value={branchId} />
      {answered && recordingField(lookups.multiBranch ? "sm:col-span-2" : undefined)}
      <Field label="Next follow-up" className={followUp ? undefined : "sm:col-span-2"}>
        <DateTimePicker name="next_follow_up_at" tz={tz} placeholder="No follow-up" onChange={setFollowUp} />
        <p className="text-xs text-muted-foreground">Empty clears an overdue follow-up.</p>
      </Field>
      {followUp && (
        <TextField label="Task" name="task_title" required maxLength={200} placeholder="e.g. Call back about pricing" />
      )}
      <TextAreaField
        label="Remarks"
        name="remarks"
        rows={2}
        maxLength={2000}
        placeholder="What was discussed, next steps…"
        className="sm:col-span-2"
      />
      <SubmitButton pending={pending} pendingText={pendingText} className="sm:col-span-2">
        Log call
      </SubmitButton>
    </form>
  );
}

const MAX_RECORDING_BYTES = 25 * 1024 * 1024;

function fileSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function RecordingField({
  className,
  projectId,
  value,
  uploading,
  onUploading,
  onChange,
}: {
  className?: string;
  projectId: string;
  value: Recording | null;
  uploading: boolean;
  onUploading: (v: boolean) => void;
  onChange: (r: Recording | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"file" | "link">("file");
  const [dragging, setDragging] = useState(false);

  const upload = async (file: File) => {
    if (!file.type.startsWith("audio/"))
      return toast.error("Choose an audio file (MP3, WAV, M4A…)");
    if (file.size > MAX_RECORDING_BYTES)
      return toast.error("Recording must be 25 MB or smaller");
    const ext =
      /\.([a-z0-9]{1,5})$/i.exec(file.name)?.[1]?.toLowerCase() ?? "audio";
    const path = `${projectId}/${crypto.randomUUID()}.${ext}`;
    onUploading(true);
    const { error } = await createClient()
      .storage.from(RECORDINGS_BUCKET)
      .upload(path, file, { contentType: file.type });
    onUploading(false);
    if (error) return toast.error(storageError(error));
    onChange({ path, name: file.name, size: file.size });
  };

  const toggle = (
    <button
      type="button"
      onClick={() => {
        onChange(null);
        setMode(mode === "file" ? "link" : "file");
      }}
      className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
    >
      {mode === "file"
        ? "Paste a link instead? Click here"
        : "Upload a file instead? Click here"}
    </button>
  );

  if (mode === "link") {
    return (
      <Field label="Recording" className={className}>
        <Input name="recording_url" type="url" placeholder="https://…" />
        {toggle}
      </Field>
    );
  }

  return (
    <Field label="Recording" className={className}>
      <input type="hidden" name="recording_path" value={value?.path ?? ""} />
      <input
        ref={input}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      {value ? (
        <div className="flex h-9 items-center gap-2 rounded-md border bg-muted/40 px-2.5 text-sm">
          <FileAudioIcon className="size-4 shrink-0 text-primary" />
          <span className="min-w-0 flex-1 truncate">{value.name}</span>
          <span className="shrink-0 text-xs text-muted-foreground">
            {fileSize(value.size)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label="Remove recording"
            onClick={() => onChange(null)}
          >
            <XIcon />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          onClick={() => input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) upload(file);
          }}
          className={cn(
            "flex h-9 items-center justify-center gap-2 rounded-md border border-dashed px-2.5 text-sm text-muted-foreground transition hover:border-primary/50 hover:text-foreground disabled:opacity-60",
            dragging && "border-primary bg-primary/5 text-primary",
          )}
        >
          {uploading ? (
            <Loader2Icon className="size-4 animate-spin" />
          ) : (
            <UploadIcon className="size-4" />
          )}
          {uploading ? "Uploading…" : "Upload audio (max 25 MB)"}
        </button>
      )}
      {!uploading && !value && toggle}
    </Field>
  );
}
