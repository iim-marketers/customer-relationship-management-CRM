"use client";

import { AlarmClockIcon, CalendarCheckIcon, CalendarIcon, CircleCheckIcon, CircleDashedIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fmt, formatInTz } from "@/lib/dates";
import type { Lead } from "@/lib/types";
import { cn, initials } from "@/lib/utils";

export type ActivityState = "overdue" | "today" | "planned" | "none" | "converted";

export const ACTIVITY: Record<ActivityState, { bar: string; chip: string; label: string; icon: React.ComponentType<{ className?: string }> }> = {
  overdue: { bar: "bg-destructive", chip: "bg-destructive/10 text-destructive", label: "Overdue", icon: AlarmClockIcon },
  today: { bar: "bg-warning", chip: "bg-warning/12 text-warning", label: "Due today", icon: CalendarCheckIcon },
  planned: { bar: "bg-success", chip: "bg-success/10 text-success", label: "Planned", icon: CalendarIcon },
  none: { bar: "bg-muted-foreground/25", chip: "bg-muted text-muted-foreground", label: "No follow-up", icon: CircleDashedIcon },
  converted: { bar: "bg-info", chip: "bg-info/10 text-info", label: "Converted", icon: CircleCheckIcon },
};

export function activityState(lead: Lead, nowIso: string, todayEndIso: string): ActivityState {
  if (lead.contact_id) return "converted";
  if (!lead.follow_up_at) return "none";
  if (lead.follow_up_at < nowIso) return "overdue";
  if (lead.follow_up_at < todayEndIso) return "today";
  return "planned";
}

const PALETTE = ["#f06050", "#5b6dd1", "#017e84", "#6cc1ed", "#814968", "#eb7e7f", "#2c8397", "#475577", "#d6145f", "#30c381", "#9365b8"];
export function tint(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
}

export function TintChip({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
  const c = tint(id);
  return (
    <span
      className={cn("inline-flex max-w-full items-center truncate rounded-md px-1.5 py-px text-[11px] font-medium", className)}
      style={{ color: c, backgroundColor: `color-mix(in oklch, ${c} 13%, transparent)` }}
    >
      {children}
    </span>
  );
}

export function FollowUpChip({
  lead,
  state,
  tz,
  className,
  hideNoneIcon,
}: {
  lead: Lead;
  state: ActivityState;
  tz: string;
  className?: string;
  hideNoneIcon?: boolean;
}) {
  const a = ACTIVITY[state];
  const short = (iso: string) => formatInTz(iso, tz, { day: "numeric", month: "short" });
  const text =
    state === "overdue"
      ? short(lead.follow_up_at!)
      : state === "today"
        ? `Today, ${fmt.time(lead.follow_up_at, tz)}`
        : state === "planned"
          ? short(lead.follow_up_at!)
          : a.label;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap", a.chip, className)}>
          {!(hideNoneIcon && state === "none") && <a.icon className="size-3" />}
          {text}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {lead.follow_up_at && state !== "none" && state !== "converted" ? `${a.label} · ${fmt.dateTime(lead.follow_up_at, tz)}` : a.label}
      </TooltipContent>
    </Tooltip>
  );
}

export function MemberAvatar({ member, className }: { member: { id: string; name: string } | undefined; className?: string }) {
  return (
    <span
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full text-[10px] font-semibold text-white ring-2 ring-card",
        !member && "border border-dashed border-muted-foreground/50 bg-transparent text-muted-foreground ring-0",
        className,
      )}
      style={member ? { background: tint(member.id) } : undefined}
    >
      {member ? initials(member.name) : "?"}
    </span>
  );
}
