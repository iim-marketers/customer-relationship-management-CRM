"use client";

import { useState } from "react";
import { moveLeadStage, setFollowUp } from "@/app/p/[slug]/(crm)/actions";
import { DateTimePicker } from "@/components/crm/date-time-picker";
import { Field, TextField } from "@/components/crm/fields";
import { suggestedFollowUp } from "@/components/crm/stage-move";
import { onSubmitForm, useAction } from "@/components/crm/use-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { Stage } from "@/lib/types";

export function LeadInterestDialog({
  slug,
  tz,
  lead,
  stages,
  open,
  onOpenChange,
}: {
  slug: string;
  tz: string;
  lead: { id: string; name: string };
  stages: Stage[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
        <InterestSteps slug={slug} tz={tz} lead={lead} stages={stages} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function InterestSteps({
  slug,
  tz,
  lead,
  stages,
  onDone,
}: {
  slug: string;
  tz: string;
  lead: { id: string; name: string };
  stages: Stage[];
  onDone: () => void;
}) {
  const [step, setStep] = useState<"ask" | "followUp">("ask");
  const [wall, setWall] = useState(() => suggestedFollowUp(null, tz));
  const { pending, run } = useAction();
  const followUpStage = stages.find((s) => s.kind === "open" && /follow[\s-]?up/i.test(s.name));
  const lostStage = stages.find((s) => s.kind === "lost");

  const markLost = () => {
    if (lostStage) run(() => moveLeadStage(slug, lead.id, lostStage.id), onDone);
  };

  const scheduleFollowUp = (fd: FormData) => {
    const task = String(fd.get("task_title") ?? "");
    run(
      () =>
        followUpStage
          ? moveLeadStage(slug, lead.id, followUpStage.id, { followUp: wall, task })
          : setFollowUp(slug, lead.id, wall, task),
      onDone,
    );
  };

  if (step === "ask") {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Is {lead.name} interested?</DialogTitle>
          <DialogDescription>
            No follow-up was set on the call.{" "}
            {followUpStage ? `Interested leads move to ${followUpStage.name}` : "Interested leads get a follow-up"}
            {lostStage ? `, others move to ${lostStage.name}.` : "."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={pending || !lostStage} onClick={markLost}>
            {pending ? "Saving…" : "Not interested"}
          </Button>
          <Button disabled={pending} onClick={() => setStep("followUp")}>
            Interested
          </Button>
        </DialogFooter>
      </>
    );
  }

  return (
    <form onSubmit={onSubmitForm(scheduleFollowUp)} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Schedule a follow-up</DialogTitle>
        <DialogDescription>
          {followUpStage
            ? `${lead.name} will move to ${followUpStage.name}. When should someone follow up?`
            : `When should someone follow up with ${lead.name}?`}
        </DialogDescription>
      </DialogHeader>
      <Field label="Next follow-up" required>
        <DateTimePicker value={wall} onChange={setWall} tz={tz} required />
      </Field>
      <TextField label="Task" name="task_title" required maxLength={200} placeholder="e.g. Call back about pricing" />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={() => setStep("ask")}>
          Back
        </Button>
        <Button type="submit" disabled={pending || !wall}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}
