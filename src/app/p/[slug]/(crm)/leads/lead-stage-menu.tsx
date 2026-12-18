"use client";

import { ChevronDownIcon, CircleXIcon, TrophyIcon } from "lucide-react";
import { createContext, useContext, useOptimistic, useState } from "react";
import { moveLeadStage } from "@/app/p/[slug]/(crm)/actions";
import { CallLogDialog } from "@/app/p/[slug]/(crm)/call-logs/call-log-dialog";
import { StageBadge } from "@/components/crm/badges";
import { type MovableLead, promptsCallLog, useStageMove } from "@/components/crm/stage-move";
import { useAction } from "@/components/crm/use-action";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toZonedInput } from "@/lib/dates";
import type { ClientLookups } from "@/lib/project";
import type { Lead, Stage } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LeadInterestDialog } from "./lead-interest-dialog";

type CallLead = MovableLead & Pick<Lead, "phone" | "branch_id" | "project_id">;

const LogCallContext = createContext<((lead: CallLead) => void) | null>(null);

export function LeadCallLogProvider({
  slug,
  tz,
  lookups,
  children,
}: {
  slug: string;
  tz: string;
  lookups: ClientLookups;
  children: React.ReactNode;
}) {
  const [target, setTarget] = useState<{ lead: CallLead; when: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const show = (lead: CallLead) => {
    setTarget({ lead, when: toZonedInput(new Date(), tz) });
    setAsking(false);
    setOpen(true);
  };

  return (
    <LogCallContext.Provider value={show}>
      {children}
      {target && (
        <>
          <CallLogDialog
            key={target.lead.id}
            slug={slug}
            projectId={target.lead.project_id}
            lookups={lookups}
            tz={tz}
            defaultWhen={target.when}
            lead={target.lead}
            open={open}
            onOpenChange={setOpen}
            onLogged={(withFollowUp) => setAsking(!withFollowUp)}
          />
          <LeadInterestDialog
            key={`${target.lead.id}-interest`}
            slug={slug}
            tz={tz}
            lead={target.lead}
            stages={lookups.stages}
            open={asking}
            onOpenChange={setAsking}
          />
        </>
      )}
    </LogCallContext.Provider>
  );
}

export function LeadStageMenu({
  slug,
  tz,
  lead,
  stages,
}: {
  slug: string;
  tz: string;
  lead: CallLead;
  stages: Stage[];
}) {
  const { pending, run } = useAction();
  const logCall = useContext(LogCallContext);
  const [current, setCurrent] = useOptimistic(lead.stage_id);
  const stage = stages.find((s) => s.id === current);
  const { requestMove, checking, dialogs } = useStageMove({
    slug,
    tz,
    stages,
    commit: (leadId, to, opts) => {
      const thenLogCall = promptsCallLog(
        stages.find((s) => s.id === lead.stage_id),
        stages.find((s) => s.id === to),
      );
      run(
        async () => {
          setCurrent(to);
          return moveLeadStage(slug, leadId, to, opts);
        },
        () => {
          if (thenLogCall) logCall?.(lead);
        },
      );
    },
  });

  if (lead.contact_id) {
    return stage ? <StageBadge stage={stage} /> : null;
  }

  const busy = pending || checking;

  return (
    <>
      {dialogs}
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={busy}
          aria-label={`Change status${stage ? ` (currently ${stage.name})` : ""}`}
          className={cn(
            "group/stage -my-1 -ml-1 flex items-center gap-1 rounded-md p-1 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 aria-expanded:bg-muted",
            busy && "opacity-50",
          )}
        >
          {stage ? <StageBadge stage={stage} /> : <span className="text-xs text-muted-foreground">No status</span>}
          <ChevronDownIcon className="size-3.5 text-muted-foreground opacity-60 group-hover/stage:opacity-100" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-48">
          <DropdownMenuLabel className="text-xs text-muted-foreground">Move to</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuRadioGroup value={current} onValueChange={(to) => !busy && requestMove(lead, to)}>
            {stages.map((s) => {
              const KindIcon = s.kind === "won" ? TrophyIcon : s.kind === "lost" ? CircleXIcon : null;
              return (
                <DropdownMenuRadioItem key={s.id} value={s.id}>
                  {KindIcon ? (
                    <KindIcon className="size-3.5" style={{ color: s.color }} />
                  ) : (
                    <span className="mx-0.5 size-2 shrink-0 rounded-full" style={{ background: s.color }} />
                  )}
                  <span className="truncate">{s.name}</span>
                </DropdownMenuRadioItem>
              );
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
