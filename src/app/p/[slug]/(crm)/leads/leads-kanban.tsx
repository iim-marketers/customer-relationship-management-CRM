"use client";

import { CircleXIcon, EllipsisIcon, InboxIcon, MailIcon, MapPinIcon, PhoneIcon, PlusIcon, RepeatIcon, Trash2Icon, TrophyIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteLead, moveLeadStage } from "@/app/p/[slug]/(crm)/actions";
import { LeadFormDialog } from "@/components/crm/dialogs/lead-form-dialog";
import { useAction } from "@/components/crm/use-action";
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
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ClientLookups } from "@/lib/project";
import type { Lead, Stage } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ACTIVITY, type ActivityState, activityState, FollowUpChip, MemberAvatar, TintChip } from "./lead-ui";

type Column = { stage: Stage; leads: Lead[]; count: number };

const TALLY_ORDER = ["overdue", "today", "planned", "converted", "none"] as const;

const EDGE_X = 120;
const EDGE_Y = 72;
const MAX_SPEED = 22;

function edgeSpeed(pos: number, start: number, end: number, edge: number) {
  const size = Math.min(edge, (end - start) / 3);
  const ramp = (d: number) => Math.round(3 + (1 - Math.max(0, d) / size) ** 2 * (MAX_SPEED - 3));
  if (pos < start + size) return -ramp(pos - start);
  if (pos > end - size) return ramp(end - pos);
  return 0;
}

type Velocity = { x: number; y: number; board: HTMLElement | null; col: HTMLElement | null };

function useDragAutoScroll() {
  const vel = useRef<Velocity>({ x: 0, y: 0, board: null, col: null });
  const frame = useRef<number | null>(null);
  const [active, setActive] = useState(false);

  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );

  const tick = () => {
    const { x, y, board, col } = vel.current;
    if (!board || (!x && !y)) {
      frame.current = null;
      return;
    }
    if (x) board.scrollLeft += x;
    if (y && col) col.scrollTop += y;
    frame.current = requestAnimationFrame(tick);
  };

  const stop = () => {
    vel.current = { x: 0, y: 0, board: null, col: null };
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  return {
    active,
    begin: () => setActive(true),
    track: (e: React.DragEvent<HTMLElement>) => {
      const board = e.currentTarget;
      const b = board.getBoundingClientRect();
      const col = (e.target as HTMLElement).closest<HTMLElement>("[data-drag-scroll]");
      const c = col?.getBoundingClientRect();
      vel.current = {
        x: edgeSpeed(e.clientX, b.left, b.right, EDGE_X),
        y: c ? edgeSpeed(e.clientY, c.top, c.bottom, EDGE_Y) : 0,
        board,
        col,
      };
      if (frame.current === null && (vel.current.x || vel.current.y)) frame.current = requestAnimationFrame(tick);
    },
    leave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node)) stop();
    },
    end: () => {
      stop();
      setActive(false);
    },
  };
}

export function LeadsKanban({
  slug,
  tz,
  lookups,
  columns,
  canDelete,
  limit,
  nowIso,
  todayEndIso,
}: {
  slug: string;
  tz: string;
  lookups: ClientLookups;
  columns: Column[];
  canDelete: boolean;
  limit: number;
  nowIso: string;
  todayEndIso: string;
}) {
  const [, start] = useTransition();
  const [dragOver, setDragOver] = useState<string | null>(null);
  const autoScroll = useDragAutoScroll();
  const [optimistic, move] = useOptimistic(columns, (cols, { leadId, to }: { leadId: string; to: string }) => {
    const lead = cols.flatMap((c) => c.leads).find((l) => l.id === leadId);
    if (!lead) return cols;
    return cols.map((c) => {
      if (c.stage.id === lead.stage_id) return { ...c, leads: c.leads.filter((l) => l.id !== leadId), count: c.count - 1 };
      if (c.stage.id === to) return { ...c, leads: [{ ...lead, stage_id: to }, ...c.leads], count: c.count + 1 };
      return c;
    });
  });

  const onDrop = (stageId: string, e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(null);
    const leadId = e.dataTransfer.getData("text/lead-id");
    const from = e.dataTransfer.getData("text/from-stage");
    if (!leadId || from === stageId) return;
    start(async () => {
      move({ leadId, to: stageId });
      const r = await moveLeadStage(slug, leadId, stageId);
      if (r.ok) toast.success(r.message);
      else toast.error(r.error);
    });
  };

  return (
    <div
      onDragStart={autoScroll.begin}
      onDragOver={autoScroll.track}
      onDragLeave={autoScroll.leave}
      onDrop={autoScroll.end}
      onDragEnd={autoScroll.end}
      className={cn(
        "-mx-3 flex scroll-px-3 gap-3 overflow-x-auto px-3 pb-3 sm:-mx-4 sm:scroll-px-4 sm:px-4 lg:-mx-6 lg:scroll-px-6 lg:px-6",
        autoScroll.active ? "snap-none" : "snap-x",
      )}
    >
      {optimistic.map(({ stage, leads, count }) => {
        const states = leads.map((l) => activityState(l, nowIso, todayEndIso));
        const tally = TALLY_ORDER.map((k) => ({ k, n: states.filter((s) => s === k).length })).filter((t) => t.n > 0);
        const KindIcon = stage.kind === "won" ? TrophyIcon : stage.kind === "lost" ? CircleXIcon : null;
        return (
          <section
            key={stage.id}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(stage.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver((s) => (s === stage.id ? null : s));
            }}
            onDrop={(e) => onDrop(stage.id, e)}
            className={cn(
              "group/col flex h-[calc(100svh-14rem)] min-h-96 w-[85vw] max-w-72 shrink-0 snap-start flex-col overflow-hidden rounded-lg border border-t-[3px] bg-muted/60 transition-colors sm:w-72 dark:bg-muted/30",
              dragOver === stage.id && "border-primary/50 bg-accent/70 dark:bg-accent/40",
            )}
            style={{ borderTopColor: stage.color }}
          >
            <header className="px-3 pt-2.5 pb-2">
              <div className="flex items-center gap-2">
                {KindIcon ? (
                  <KindIcon className="size-4 shrink-0" style={{ color: stage.color }} />
                ) : (
                  <span className="size-2 shrink-0 rounded-full" style={{ background: stage.color }} />
                )}
                <h2 className="truncate text-sm font-semibold">{stage.name}</h2>
                <span className="rounded-full bg-background px-1.5 py-px text-xs font-semibold text-muted-foreground tabular-nums ring-1 ring-border">
                  {count}
                </span>
                <LeadFormDialog
                  slug={slug}
                  tz={tz}
                  lookups={lookups}
                  defaultStageId={stage.id}
                  trigger={
                    <Button variant="ghost" size="icon-xs" aria-label={`Add lead to ${stage.name}`} className="ml-auto text-muted-foreground hover:bg-background">
                      <PlusIcon />
                    </Button>
                  }
                />
              </div>
              <div className="mt-2 flex h-1 overflow-hidden rounded-full bg-border/60">
                {tally.map(({ k, n }) => (
                  <Tooltip key={k}>
                    <TooltipTrigger asChild>
                      <span className={cn("h-full", ACTIVITY[k].bar)} style={{ width: `${(n / leads.length) * 100}%` }} />
                    </TooltipTrigger>
                    <TooltipContent>
                      {ACTIVITY[k].label}: {n}
                    </TooltipContent>
                  </Tooltip>
                ))}
              </div>
            </header>

            <div data-drag-scroll className="flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
              {leads.map((lead, i) => (
                <LeadCard key={lead.id} slug={slug} tz={tz} lead={lead} lookups={lookups} canDelete={canDelete} state={states[i]} />
              ))}
              {leads.length === 0 && (
                <div
                  className={cn(
                    "flex h-35 shrink-0 flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-muted-foreground/25 px-4 text-center text-xs text-muted-foreground",
                    dragOver === stage.id && "border-primary/50 text-primary",
                  )}
                >
                  <InboxIcon className="size-5 opacity-60" />
                  {dragOver === stage.id ? "Release to move here" : "No leads in this stage"}
                </div>
              )}
              {count > limit && (
                <Link
                  href={`/p/${slug}/leads?view=list&stage=${stage.id}`}
                  className="rounded-md py-2 text-center text-xs font-medium text-info hover:bg-background"
                >
                  View all {count} in list
                </Link>
              )}
            </div>

            <LeadFormDialog
              slug={slug}
              tz={tz}
              lookups={lookups}
              defaultStageId={stage.id}
              trigger={
                <button
                  type="button"
                  className="mx-2 mb-2 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition hover:bg-background hover:text-foreground"
                >
                  <PlusIcon className="size-3.5" /> Add lead
                </button>
              }
            />
          </section>
        );
      })}
    </div>
  );
}

function LeadCard({
  slug,
  tz,
  lead,
  lookups,
  canDelete,
  state,
}: {
  slug: string;
  tz: string;
  lead: Lead;
  lookups: ClientLookups;
  canDelete: boolean;
  state: ActivityState;
}) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [confirm, setConfirm] = useState(false);
  const [dragging, setDragging] = useState(false);
  const href = `/p/${slug}/leads/${lead.id}`;
  const source = lookups.sources.find((s) => s.id === lead.source_id);
  const service = lookups.services.find((s) => s.id === lead.service_id)?.name;
  const member = lookups.members.find((m) => m.id === lead.assigned_to);
  const branch = lookups.branches.find((b) => b.id === lead.branch_id)?.name;
  const contact = lead.phone ?? lead.email;

  return (
    <article
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/lead-id", lead.id);
        e.dataTransfer.setData("text/from-stage", lead.stage_id);
        e.dataTransfer.effectAllowed = "move";
        setDragging(true);
      }}
      onDragEnd={() => setDragging(false)}
      onClick={(e) => {
        // Ignore clicks on controls and on portalled menus/dialogs (React bubbles those through the card).
        if (!e.currentTarget.contains(e.target as Node) || (e.target as HTMLElement).closest("a,button")) return;
        router.push(href);
      }}
      className={cn(
        "group relative shrink-0 cursor-pointer rounded-md border bg-card p-3 shadow-xs transition hover:border-primary/40 hover:shadow-md active:cursor-grabbing",
        state === "overdue" && "border-l-2 border-l-destructive",
        (pending || dragging) && "opacity-50",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Link href={href} className="block truncate text-sm font-semibold hover:text-primary">
            {lead.name}
          </Link>
          {service && <div className="mt-0.5 truncate text-xs text-foreground/70">{service}</div>}
        </div>
        {canDelete && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Lead options"
                className="-mt-1 -mr-1.5 text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={href}>Open</Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>
                <Trash2Icon /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div className="mt-2 space-y-1 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          {lead.phone ? <PhoneIcon className="size-3 shrink-0" /> : <MailIcon className="size-3 shrink-0" />}
          <span className="truncate tabular-nums">{contact ?? "No contact info"}</span>
        </div>
        {branch && (
          <div className="flex items-center gap-1.5">
            <MapPinIcon className="size-3 shrink-0" />
            <span className="truncate">{branch}</span>
          </div>
        )}
      </div>

      {(source || lead.enquiry_count > 1) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {source && <TintChip id={source.id}>{source.name}</TintChip>}
          {lead.enquiry_count > 1 && (
            <span className="inline-flex items-center gap-1 rounded-md bg-warning/12 px-1.5 py-px text-[11px] font-medium text-warning">
              <RepeatIcon className="size-3" /> {lead.enquiry_count} enquiries
            </span>
          )}
        </div>
      )}

      <div className="-mx-3 mt-2.5 flex items-center gap-2 border-t px-3 pt-2.5">
        <FollowUpChip lead={lead} state={state} tz={tz} />
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="ml-auto">
              <MemberAvatar member={member} />
            </span>
          </TooltipTrigger>
          <TooltipContent>{member?.name ?? "Unassigned"}</TooltipContent>
        </Tooltip>
      </div>

      {canDelete && (
        <AlertDialog open={confirm} onOpenChange={setConfirm}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {lead.name}?</AlertDialogTitle>
              <AlertDialogDescription>This removes the lead and its activity history. It can&apos;t be undone.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={() => run(() => deleteLead(slug, lead.id))}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </article>
  );
}
