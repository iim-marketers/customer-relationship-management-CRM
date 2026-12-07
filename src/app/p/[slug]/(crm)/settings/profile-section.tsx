"use client";

import { ImageUpIcon, Loader2Icon, TriangleAlertIcon } from "lucide-react";
import { storageError } from "@/lib/errors";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Field, SelectField, TextField } from "@/components/crm/fields";
import { ProjectLogo } from "@/components/crm/project-logo";
import { onSubmitForm, useAction } from "@/components/crm/use-action";
import { PendingButton, SubmitButton } from "@/components/submit-button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { INDUSTRIES } from "@/lib/industries";
import { createClient } from "@/lib/supabase/client";
import type { Project } from "@/lib/types";
import { deleteProject, updateProjectProfile } from "./actions";
import { TIMEZONES } from "./master-config";

export function ProfileSection({ project, isAdmin, isOwner }: { project: Project; isAdmin: boolean; isOwner: boolean }) {
  const { pending, run } = useAction();
  const [logo, setLogo] = useState(project.logo_url ?? "");
  const [name, setName] = useState(project.name);
  const zones = TIMEZONES.includes(project.timezone) ? TIMEZONES : [project.timezone, ...TIMEZONES];

  return (
    <div className="space-y-6">
      <form onSubmit={onSubmitForm((fd) => run(() => updateProjectProfile(project.slug, fd)))} className="grid gap-4 sm:grid-cols-2">
        <fieldset disabled={!isAdmin} className="contents">
          <TextField label="Project name" name="name" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          <TextField
            label="Contacts are called"
            name="contact_label"
            required
            defaultValue={project.contact_label}
            placeholder="Customers, Patients, Clients…"
          />
          <SelectField
            label="Industry"
            name="industry"
            noneLabel="Not set"
            options={INDUSTRIES.map((i) => ({ value: i.value, label: i.label }))}
            defaultValue={project.industry}
          />
          <SelectField label="Timezone" name="timezone" required options={zones.map((z) => ({ value: z, label: z.replace("_", " ") }))} defaultValue={project.timezone} />
          <LogoField projectId={project.id} name={name} value={logo} onChange={setLogo} disabled={!isAdmin} />
          {isAdmin && (
            <SubmitButton pending={pending} pendingText="Saving…" className="sm:col-span-2 sm:justify-self-start">
              Save changes
            </SubmitButton>
          )}
        </fieldset>
      </form>

      {isOwner && <DangerZone slug={project.slug} />}
    </div>
  );
}

const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

function LogoField({
  projectId,
  name,
  value,
  onChange,
  disabled,
}: {
  projectId: string;
  name: string;
  value: string;
  onChange: (url: string) => void;
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    const ext = LOGO_TYPES[file.type];
    if (!ext) return toast.error("Use a PNG, JPG or WebP image");
    if (file.size > LOGO_MAX_BYTES) return toast.error("Logo must be 2 MB or smaller");
    setUploading(true);
    const storage = createClient().storage.from("project-logos");
    const path = `${projectId}/logo-${Date.now()}.${ext}`;
    const { error } = await storage.upload(path, file, { contentType: file.type, cacheControl: "31536000" });
    setUploading(false);
    if (error) return toast.error(storageError(error));
    onChange(storage.getPublicUrl(path).data.publicUrl);
    toast.success("Logo uploaded. Save changes to apply it.");
  };

  return (
    <Field label="Logo" className="sm:col-span-2">
      <input type="hidden" name="logo_url" value={value} />
      <input
        ref={input}
        type="file"
        accept={Object.keys(LOGO_TYPES).join(",")}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      <div className="flex items-center gap-4">
        <ProjectLogo project={{ name, logo_url: value || null }} className="size-14 border" />
        <div className="space-y-1.5">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={disabled || uploading} onClick={() => input.current?.click()}>
              {uploading ? <Loader2Icon className="animate-spin" /> : <ImageUpIcon />}
              {uploading ? "Uploading…" : value ? "Replace" : "Upload logo"}
            </Button>
            {value && (
              <Button type="button" variant="ghost" size="sm" disabled={disabled || uploading} onClick={() => onChange("")}>
                Remove
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">PNG, JPG or WebP, up to 2 MB. A square image works best.</p>
        </div>
      </div>
    </Field>
  );
}

function DangerZone({ slug }: { slug: string }) {
  const [confirm, setConfirm] = useState("");
  const { pending, run } = useAction();
  return (
    <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-destructive">
            <TriangleAlertIcon className="size-4" /> Delete project
          </h3>
          <p className="text-sm text-muted-foreground">Permanently deletes every lead, appointment, call and setting in this project, and every team login for it.</p>
        </div>
        <AlertDialog onOpenChange={() => setConfirm("")}>
          <AlertDialogTrigger asChild>
            <Button variant="destructive">Delete project</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this project for everyone?</AlertDialogTitle>
              <AlertDialogDescription>
                Your login and every team member&apos;s login are deleted too, so the emails can be used to sign up again. This can&apos;t be undone. Type <span className="font-mono font-semibold text-foreground">{slug}</span> to confirm.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={slug} autoComplete="off" className="font-mono" />
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <PendingButton variant="destructive" pending={pending} pendingText="Deleting…" disabled={confirm !== slug} onClick={() => run(() => deleteProject(slug, confirm))}>
                Delete forever
              </PendingButton>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
