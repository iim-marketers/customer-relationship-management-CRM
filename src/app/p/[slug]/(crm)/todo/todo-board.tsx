"use client";

import {
  AlarmClockIcon,
  CalendarClockIcon,
  CalendarDaysIcon,
  CheckIcon,
  CircleCheckIcon,
  ClipboardCheckIcon,
  MoreHorizontalIcon,
  RotateCcwIcon,
  SunriseIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState } from "react";
import { deleteTask, setFollowUp, toggleTask } from "@/app/p/[slug]/(crm)/actions";
import { StageBadge } from "@/components/crm/badges";
import { useNavTransition } from "@/components/crm/nav-transition";
import { EmptyState } from "@/components/crm/panel";
import { useAction } from "@/components/crm/use-action";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { addDaysYmd, toZonedInput } from "@/lib/dates";
import type { Stage } from "@/lib/types";
import { cn, stageSlug } from "@/lib/utils";

export type TodoItem = {
  kind: "follow_up" | "task";
  id: string;
  leadId: string | null;
  title: string;
  subtitle: string;
  time: string;
  meta: string;
  stageId: string | null;
  assignedTo: string | null;
  overdue: boolean;
  done: boolean;
};

export function TodoBoard({
  slug,
  tz,
  userId,
  stages,
  overdue,
  scheduled,
  dayLabel,
  filter,
}: {
  slug: string;
  tz: string;
  userId: string;
  stages: Stage[];
  overdue: TodoItem[];
  scheduled: TodoItem[];
  dayLabel: string;
  filter: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const all = [...overdue, ...scheduled];
  const chipsRef = useRef<HTMLDivElement>(null);
  const [loading, startTransition] = useNavTransition();
  const [activeFilter, setActiveFilter] = useOptimistic(filter);

  const centerChip = (chip: HTMLElement, behavior: ScrollBehavior) => {
    const row = chipsRef.current;
    if (!row) return;
    row.scrollTo({ left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior });
  };

  useEffect(() => {
    const active = chipsRef.current?.querySelector<HTMLElement>("[data-active]");
    if (active) centerChip(active, "instant");
  }, []);

  const stageKeys = new Map(stages.map((s) => [s.id, stageSlug(s.name)]));

  const matches = (i: TodoItem, f: string) =>
    f === "all" ||
    (f === "mine" && i.assignedTo === userId) ||
    (f === "tasks" && i.kind === "task") ||
    (i.stageId !== null && stageKeys.get(i.stageId) === f);

  const chips = [
    { key: "all", label: "All" },
    { key: "mine", label: "My items" },
    { key: "tasks", label: "Tasks" },
    ...stages.filter((s) => s.kind === "open").map((s) => ({ key: stageSlug(s.name), label: s.name })),
  ];

  const setFilter = (key: string) => {
    const next = new URLSearchParams(params);
    if (key === "all") next.delete("filter");
    else next.set("filter", key);
    startTransition(() => {
      setActiveFilter(key);
      router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
    });
  };

  const visibleOverdue = overdue.filter((i) => matches(i, filter));
  const visibleScheduled = scheduled.filter((i) => matches(i, filter));

  return (
    <>
      <div ref={chipsRef} className="relative mb-5 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {chips.map((c) => {
          const count = all.filter((i) => !i.done && matches(i, c.key)).length;
          const active = activeFilter === c.key;
          return (
            <button
              key={c.key}
              data-active={active || undefined}
              onClick={(e) => {
                centerChip(e.currentTarget, "smooth");
                setFilter(c.key);
              }}
              className={cn(
                "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border bg-card px-3.5 py-1.5 text-sm font-medium transition hover:border-primary/50",
                active && "border-primary bg-primary text-primary-foreground",
              )}
            >
              {c.label}
              <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active ? "bg-black/15" : "bg-muted")}>{count}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <TodoSkeleton />
      ) : (
        <>
          {visibleOverdue.length > 0 && (
            <Section title="Overdue" count={visibleOverdue.length} danger>
              {visibleOverdue.map((i) => (
                <TodoRow key={`${i.kind}-${i.id}`} item={i} slug={slug} tz={tz} stages={stages} />
              ))}
            </Section>
          )}

          <Section title={dayLabel} count={visibleScheduled.length}>
            {visibleScheduled.length === 0 ? (
              <EmptyState>Nothing scheduled{filter !== "all" ? " for this filter" : ""}.</EmptyState>
            ) : (
              visibleScheduled.map((i) => <TodoRow key={`${i.kind}-${i.id}`} item={i} slug={slug} tz={tz} stages={stages} />)
            )}
          </Section>
        </>
      )}
    </>
  );
}

function TodoSkeleton() {
  return (
    <section className="mb-6" aria-busy="true">
      <Skeleton className="mb-3 h-4 w-28" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-lg border bg-card p-3 sm:p-4">
            <Skeleton className="size-10 shrink-0 rounded-xl" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3.5 w-3/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-9 w-16" />
          </div>
        ))}
      </div>
    </section>
  );
}

function Section({ title, count, danger, children }: { title: string; count: number; danger?: boolean; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className={cn("mb-2 flex items-center gap-2 text-xs font-bold tracking-widest uppercase", danger ? "text-destructive" : "text-muted-foreground")}>
        {title}
        <span className={cn("rounded-full px-1.5 py-0.5 text-[10px]", danger ? "bg-destructive/15" : "bg-muted")}>{count}</span>
      </h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

function TodoRow({ item, slug, tz, stages }: { item: TodoItem; slug: string; tz: string; stages: Stage[] }) {
  const { pending, run } = useAction();
  const stage = stages.find((s) => s.id === item.stageId);
  const base = `/p/${slug}`;

  const snooze = (wall: string | null) => run(() => setFollowUp(slug, item.id, wall));
  const [openedAt, setOpenedAt] = useState(0);
  const todayYmd = toZonedInput(new Date(openedAt), tz).slice(0, 10);
  const inOneHour = toZonedInput(new Date(openedAt + 3600_000), tz);
  const tomorrow = `${addDaysYmd(todayYmd, 1)}T10:00`;
  const nextWeek = `${addDaysYmd(todayYmd, 7)}T10:00`;
  const shortDay = (wall: string) =>
    new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(
      new Date(`${wall.slice(0, 10)}T00:00:00Z`),
    );

  return (
    <div className={cn("flex items-center gap-3 rounded-lg border bg-card p-3 sm:p-4", pending && "opacity-60", item.done && "opacity-60")}>
      {item.kind === "task" ? (
        <button
          onClick={() => run(() => toggleTask(slug, item.id, !item.done))}
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl border transition hover:border-primary",
            item.done ? "border-success bg-success/15 text-success" : "text-muted-foreground",
          )}
          aria-label={item.done ? "Mark as not done" : "Mark as done"}
        >
          {item.done ? <CheckIcon className="size-5" /> : <ClipboardCheckIcon className="size-5" />}
        </button>
      ) : (
        <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", item.overdue ? "text-destructive" : "text-primary")}>
          <CalendarClockIcon className="size-5" />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("truncate font-semibold", item.done && "line-through")}>{item.title}</span>
          <StageBadge stage={stage} />
        </div>
        <div className={cn("text-sm", item.overdue ? "text-destructive/90" : "text-muted-foreground")}>{item.subtitle}</div>
        <div className="truncate text-xs text-muted-foreground">{[item.time, item.meta].filter(Boolean).join(" · ")}</div>
      </div>

      {item.leadId && (
        <Button variant="outline" asChild>
          <Link href={`${base}/leads/${item.leadId}`}>Open</Link>
        </Button>
      )}

      <DropdownMenu onOpenChange={(open) => open && setOpenedAt(Date.now())}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More actions">
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          {item.kind === "follow_up" ? (
            <>
              <DropdownMenuLabel>Snooze until</DropdownMenuLabel>
              <DropdownMenuItem className="py-1.5" onSelect={() => snooze(inOneHour)}>
                <AlarmClockIcon className="text-muted-foreground" /> In 1 hour
                <DropdownMenuShortcut className="tracking-normal tabular-nums">{inOneHour.slice(11)}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem className="py-1.5" onSelect={() => snooze(tomorrow)}>
                <SunriseIcon className="text-muted-foreground" /> Tomorrow morning
                <DropdownMenuShortcut className="tracking-normal tabular-nums">10:00</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuItem className="py-1.5" onSelect={() => snooze(nextWeek)}>
                <CalendarDaysIcon className="text-muted-foreground" /> Next week
                <DropdownMenuShortcut className="tracking-normal">{shortDay(nextWeek)}</DropdownMenuShortcut>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="py-1.5" onSelect={() => snooze(null)}>
                <CircleCheckIcon className="text-success" /> Mark follow-up done
              </DropdownMenuItem>
            </>
          ) : (
            <>
              <DropdownMenuItem className="py-1.5" onSelect={() => run(() => toggleTask(slug, item.id, !item.done))}>
                {item.done ? (
                  <>
                    <RotateCcwIcon className="text-muted-foreground" /> Reopen task
                  </>
                ) : (
                  <>
                    <CircleCheckIcon className="text-success" /> Mark task done
                  </>
                )}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="py-1.5" variant="destructive" onSelect={() => run(() => deleteTask(slug, item.id))}>
                <Trash2Icon /> Delete task
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
