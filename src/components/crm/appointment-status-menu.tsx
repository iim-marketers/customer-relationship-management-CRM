"use client";

import { ChevronDownIcon } from "lucide-react";
import { useOptimistic } from "react";
import { updateAppointmentStatus } from "@/app/p/[slug]/(crm)/actions";
import { AppointmentBadge } from "@/components/crm/badges";
import { useAction } from "@/components/crm/use-action";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { APPOINTMENT_STATUSES, type AppointmentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function AppointmentStatusMenu({ slug, id, status }: { slug: string; id: string; status: AppointmentStatus }) {
  const { pending, run } = useAction();
  const [current, setCurrent] = useOptimistic(status);

  const change = (next: AppointmentStatus) => {
    if (next === current || pending) return;
    run(async () => {
      setCurrent(next);
      return updateAppointmentStatus(slug, id, next);
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger disabled={pending} className={cn("flex items-center gap-1 rounded-md outline-none", pending && "opacity-70")}>
        <AppointmentBadge status={current} />
        <ChevronDownIcon className="size-3.5 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {APPOINTMENT_STATUSES.map((s) => (
          <DropdownMenuItem key={s.value} disabled={s.value === current} onSelect={() => change(s.value)}>
            {s.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
