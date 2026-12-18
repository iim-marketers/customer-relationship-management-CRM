"use client";

import { useState } from "react";
import { toast } from "sonner";
import { getUpcomingAppointment, type StageMoveOptions } from "@/app/p/[slug]/(crm)/actions";
import { DateTimePicker } from "@/components/crm/date-time-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { addDaysYmd, fmt, toZonedInput } from "@/lib/dates";
import type { Stage } from "@/lib/types";

export type MovableLead = {
  id: string;
  name: string;
  stage_id: string;
  follow_up_at: string | null;
  contact_id: string | null;
};

type Request = {
  lead: MovableLead;
  to: Stage;
  opts: StageMoveOptions;
} & ({ step: "appointment"; appointmentAt: string } | { step: "followUp"; defaultWall: string });

const asksForFollowUp = (stage: Stage) => stage.kind === "open" && /contacted/i.test(stage.name);
const isAppointmentStage = (stage: Stage | undefined) => stage?.kind === "open" && /appointment/i.test(stage.name);
export const promptsCallLog = (from: Stage | undefined, to: Stage | undefined) =>
  from?.kind === "open" && /attempting/i.test(from.name) && !!to && asksForFollowUp(to);

export function suggestedFollowUp(current: string | null, tz: string) {
  const now = new Date();
  if (current && new Date(current) > now) return toZonedInput(current, tz);
  return `${addDaysYmd(toZonedInput(now, tz).slice(0, 10), 2)}T10:00`;
}

export function useStageMove({
  slug,
  tz,
  stages,
  commit,
}: {
  slug: string;
  tz: string;
  stages: Stage[];
  commit: (leadId: string, to: string, opts: StageMoveOptions) => void;
}) {
  const [request, setRequest] = useState<Request | null>(null);
  const [checking, setChecking] = useState(false);

  const askFollowUpOrCommit = (lead: MovableLead, to: Stage, opts: StageMoveOptions) => {
    const from = stages.find((s) => s.id === lead.stage_id);
    if (asksForFollowUp(to) && !promptsCallLog(from, to)) {
      setRequest({ step: "followUp", lead, to, opts, defaultWall: suggestedFollowUp(lead.follow_up_at, tz) });
      return;
    }
    setRequest(null);
    commit(lead.id, to.id, opts);
  };

  const requestMove = async (lead: MovableLead, toId: string) => {
    const to = stages.find((s) => s.id === toId);
    if (!to || toId === lead.stage_id || checking) return;
    if (lead.contact_id) {
      toast.error("Converted leads can't change status");
      return;
    }
    const from = stages.find((s) => s.id === lead.stage_id);
    if (to.kind !== "won" && (isAppointmentStage(from) || to.kind === "lost")) {
      setChecking(true);
      const appointmentAt = await getUpcomingAppointment(slug, lead.id);
      setChecking(false);
      if (appointmentAt) {
        setRequest({ step: "appointment", lead, to, opts: {}, appointmentAt });
        return;
      }
    }
    askFollowUpOrCommit(lead, to, {});
  };

  const dialogs = (
    <Dialog open={request !== null} onOpenChange={(open) => !open && setRequest(null)}>
      <DialogContent className="sm:max-w-md">
        {request?.step === "appointment" && (
          <>
            <DialogHeader>
              <DialogTitle>Cancel upcoming appointment?</DialogTitle>
              <DialogDescription>
                {request.lead.name} has an appointment on {fmt.dateTime(request.appointmentAt, tz)}. Moving to{" "}
                {request.to.name} usually means it&apos;s no longer happening.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => askFollowUpOrCommit(request.lead, request.to, { cancelAppointments: false })}>
                Keep appointment
              </Button>
              <Button variant="destructive" onClick={() => askFollowUpOrCommit(request.lead, request.to, { cancelAppointments: true })}>
                Cancel appointment
              </Button>
            </DialogFooter>
          </>
        )}
        {request?.step === "followUp" && (
          <FollowUpStep
            key={`${request.lead.id}-${request.to.id}`}
            leadName={request.lead.name}
            stageName={request.to.name}
            defaultWall={request.defaultWall}
            tz={tz}
            onConfirm={(followUp) => {
              setRequest(null);
              commit(request.lead.id, request.to.id, { ...request.opts, followUp });
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );

  return { requestMove, checking, dialogs };
}

function FollowUpStep({
  leadName,
  stageName,
  defaultWall,
  tz,
  onConfirm,
}: {
  leadName: string;
  stageName: string;
  defaultWall: string;
  tz: string;
  onConfirm: (wall: string | null) => void;
}) {
  const [wall, setWall] = useState(defaultWall);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Next follow-up</DialogTitle>
        <DialogDescription>
          {leadName} is moving to {stageName}. When should someone follow up next?
        </DialogDescription>
      </DialogHeader>
      <DateTimePicker value={wall} onChange={setWall} tz={tz} />
      <DialogFooter>
        <Button variant="outline" onClick={() => onConfirm(null)}>
          No follow-up
        </Button>
        <Button disabled={!wall} onClick={() => onConfirm(wall)}>
          Save
        </Button>
      </DialogFooter>
    </>
  );
}
