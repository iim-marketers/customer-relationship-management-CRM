"use client";

import { FileAudioIcon, Loader2Icon, UploadIcon, XIcon } from "lucide-react";
import { storageError } from "@/lib/errors";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { createCallLog } from "@/app/p/[slug]/(crm)/actions";
import { DateTimePicker } from "@/components/crm/date-time-picker";
import {
  Field,
  SelectField,
  TextAreaField,
  TextField,
  toOptions,
} from "@/components/crm/fields";
import { onSubmitForm, useAction } from "@/components/crm/use-action";
import { SubmitButton } from "@/components/submit-button";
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

export function CallLogDialog({
  slug,
  projectId,
  lookups,
  tz,
  defaultWhen,
  trigger,
}: {
  slug: string;
  projectId: string;
  lookups: ClientLookups;
  tz: string;
  defaultWhen: string;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState<Recording | null>(null);
  const [uploading, setUploading] = useState(false);
  const { pending, run } = useAction();

  const discard = (r: Recording | null) => {
    if (r) createClient().storage.from(RECORDINGS_BUCKET).remove([r.path]);
  };

  const onOpenChange = (next: boolean) => {
    if (!next) {
      discard(recording);
      setRecording(null);
    }
    setOpen(next);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Log call</DialogTitle>
          <DialogDescription>
            Calls are linked automatically to a lead or record with the same
            phone number.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={onSubmitForm((fd) =>
            run(
              () => createCallLog(slug, fd),
              () => {
                setRecording(null);
                setOpen(false);
              },
            ),
          )}
          className="grid gap-4 sm:grid-cols-2"
        >
          <TextField
            label="Phone"
            name="phone"
            type="tel"
            required
            placeholder="e.g., 9876543210"
          />
          <TextField
            label="Contact name"
            name="contact_name"
            placeholder="e.g., John Doe"
          />
          <SelectField
            label="Type"
            name="direction"
            options={[
              { value: "incoming", label: "Incoming" },
              { value: "outgoing", label: "Outgoing" },
            ]}
            defaultValue="incoming"
          />
          <SelectField
            label="Status"
            name="status"
            options={[
              { value: "answered", label: "Answered" },
              { value: "missed", label: "Missed" },
              { value: "busy", label: "Busy" },
              { value: "failed", label: "Failed" },
            ]}
            defaultValue="answered"
          />
          <Field label="Duration">
            <div className="flex items-center gap-2">
              <Input
                name="minutes"
                type="number"
                min={0}
                placeholder="0"
                aria-label="Minutes"
              />
              <span className="text-sm text-muted-foreground">m</span>
              <Input
                name="seconds"
                type="number"
                min={0}
                max={59}
                placeholder="0"
                aria-label="Seconds"
              />
              <span className="text-sm text-muted-foreground">s</span>
            </div>
          </Field>
          <Field label="Called at">
            <DateTimePicker
              name="called_at"
              defaultValue={defaultWhen}
              presets={false}
            />
          </Field>
          <TextField
            label="Handled by"
            name="handled_by"
            placeholder="Agent name or number"
          />
          <TextField
            label="Agent status"
            name="agent_status"
            placeholder="e.g. Connected, Drop"
          />
          <SelectField
            label="Branch"
            name="branch_id"
            noneLabel="No branch"
            options={toOptions(lookups.branches)}
          />
          <RecordingField
            projectId={projectId}
            value={recording}
            uploading={uploading}
            onUploading={setUploading}
            onChange={(next) => {
              discard(recording);
              setRecording(next);
            }}
          />
          <Field label="Next follow-up" className="sm:col-span-2">
            <DateTimePicker
              name="next_follow_up_at"
              tz={tz}
              placeholder="No follow-up"
            />
            <p className="text-xs text-muted-foreground">
              Updates the matching lead. Leave empty after an answered call to
              clear an overdue follow-up.
            </p>
          </Field>
          <TextAreaField
            label="Remarks"
            name="remarks"
            rows={3}
            maxLength={2000}
            placeholder="What was discussed, next steps…"
            className="sm:col-span-2"
          />
          <SubmitButton
            pending={pending || uploading}
            className="sm:col-span-2"
          >
            Log call
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const MAX_RECORDING_BYTES = 25 * 1024 * 1024;

function fileSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function RecordingField({
  projectId,
  value,
  uploading,
  onUploading,
  onChange,
}: {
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
      <Field label="Recording">
        <Input name="recording_url" type="url" placeholder="https://…" />
        {toggle}
      </Field>
    );
  }

  return (
    <Field label="Recording">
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
