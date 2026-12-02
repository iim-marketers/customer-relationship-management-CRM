"use client";

import { ChevronDownIcon, CircleXIcon, TrophyIcon } from "lucide-react";
import { useOptimistic } from "react";
import { moveLeadStage } from "@/app/p/[slug]/(crm)/actions";
import { StageBadge } from "@/components/crm/badges";
import { type MovableLead, useStageMove } from "@/components/crm/stage-move";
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
import type { Stage } from "@/lib/types";
import { cn } from "@/lib/utils";

export function LeadStageMenu({
  slug,
  tz,
  lead,
  stages,
}: {
  slug: string;
  tz: string;
  lead: MovableLead;
  stages: Stage[];
}) {
  const { pending, run } = useAction();
  const [current, setCurrent] = useOptimistic(lead.stage_id);
  const stage = stages.find((s) => s.id === current);
  const { requestMove, checking, dialogs } = useStageMove({
    slug,
    tz,
    stages,
    commit: (leadId, to, opts) =>
      run(async () => {
        setCurrent(to);
        return moveLeadStage(slug, leadId, to, opts);
      }),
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
