"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createLead, updateLead } from "@/app/p/[slug]/(crm)/actions";
import { DateTimePicker } from "@/components/crm/date-time-picker";
import { BranchField, Field, SelectField, TextAreaField, TextField, toOptions } from "@/components/crm/fields";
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
import { toZonedInput } from "@/lib/dates";
import type { ClientLookups } from "@/lib/project";
import type { Lead } from "@/lib/types";

export function LeadFormDialog({
  slug,
  tz,
  lookups,
  lead,
  defaultStageId,
  trigger,
  open: openProp,
  onOpenChange,
}: {
  slug: string;
  tz: string;
  lookups: ClientLookups;
  lead?: Lead;
  defaultStageId?: string;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (next: boolean) => {
    setOpenState(next);
    onOpenChange?.(next);
  };
  const { pending, run } = useAction();
  const router = useRouter();
  const editing = Boolean(lead);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit lead" : "Add lead"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Update details, stage and follow-up."
              : "If the phone number already exists, it's logged as a repeat enquiry instead."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={onSubmitForm((fd) =>
            run(
              () =>
                lead ? updateLead(slug, lead.id, fd) : createLead(slug, fd),
              (r) => {
                setOpen(false);
                const created = r.data as { id: string } | undefined;
                if (!editing && created?.id)
                  router.push(`/p/${slug}/leads/${created.id}`);
              },
            ),
          )}
          className="grid gap-4 sm:grid-cols-2"
        >
          <TextField
            label="Name"
            name="name"
            required
            defaultValue={lead?.name}
            placeholder="Full name"
          />
          <TextField
            label="Phone"
            name="phone"
            type="tel"
            defaultValue={lead?.phone ?? ""}
            placeholder="e.g., 9876543210"
          />
          <TextField
            label="Email"
            name="email"
            type="email"
            defaultValue={lead?.email ?? ""}
          />
          <SelectField
            label="Stage"
            name="stage_id"
            required
            options={(lead?.contact_id
              ? lookups.stages.filter((s) => s.id === lead.stage_id)
              : lookups.stages
            ).map((s) => ({
              value: s.id,
              label: s.name,
            }))}
            defaultValue={
              lead?.stage_id ?? defaultStageId ?? lookups.stages[0]?.id
            }
          />
          <SelectField
            label="Source"
            name="source_id"
            noneLabel="Not set"
            options={toOptions(lookups.sources, lead?.source_id)}
            defaultValue={lead?.source_id}
          />
          <SelectField
            label="Service"
            name="service_id"
            noneLabel="Not set"
            options={toOptions(lookups.services, lead?.service_id)}
            defaultValue={lead?.service_id}
          />
          <BranchField
            lookups={lookups}
            value={lead ? lead.branch_id : lookups.soleBranchId}
          />
          {lookups.agentId ? (
            <TextField
              label="Assigned to"
              name="assigned_to_display"
              disabled
              value={lookups.members.find((m) => m.id === lookups.agentId)?.name ?? "You"}
            />
          ) : (
            <SelectField
              label="Assigned to"
              name="assigned_to"
              noneLabel="Unassigned"
              options={lookups.members.map((m) => ({
                value: m.id,
                label: m.name,
              }))}
              defaultValue={lead?.assigned_to}
            />
          )}
          <Field label="Follow-up">
            <DateTimePicker
              name="follow_up_at"
              tz={tz}
              defaultValue={toZonedInput(lead?.follow_up_at, tz)}
              placeholder="No follow-up"
            />
          </Field>
          {lookups.multiBranch && <div className="hidden sm:block" />}
          <TextAreaField
            label="Notes / enquiry"
            name="notes"
            defaultValue={lead?.notes ?? ""}
            rows={3}
            className="sm:col-span-2"
          />
          <SubmitButton pending={pending} pendingText={editing ? "Saving…" : "Adding lead…"} className="sm:col-span-2">
            {editing ? "Save changes" : "Add lead"}
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
