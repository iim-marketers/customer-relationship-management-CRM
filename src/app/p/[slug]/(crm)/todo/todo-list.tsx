"use client";

import {
  AlarmClockIcon,
  BellIcon,
  CalendarDaysIcon,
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
import {
  deleteTask,
  setFollowUp,
  toggleTask,
} from "@/app/p/[slug]/(crm)/actions";
import { StageBadge } from "@/components/crm/badges";
import { useNavTransition } from "@/components/crm/nav-transition";
import { EmptyState } from "@/components/crm/panel";
import { TablePagination } from "@/components/crm/table-pagination";
import { useAction } from "@/components/crm/use-action";
import { useFitCount } from "@/components/crm/use-fit-count";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { addDaysYmd, timeLabel, toZonedInput } from "@/lib/dates";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from "@/lib/pagination";
import type { Stage } from "@/lib/types";
import { cn, stageSlug } from "@/lib/utils";

export type TodoItem = {
  kind: "follow_up" | "task";
  id: string;
  leadId: string | null;
  name: string | null;
  meta: string;
  detail: string;
  note: string;
  time: string;
  stageId: string | null;
  assignedTo: string | null;
  overdue: boolean;
  done: boolean;
};

export function TodoList({
  slug,
  tz,
  userId,
  canDelete,
  stages,
  overdue,
  scheduled,
  dayLabel,
  filter,
}: {
  slug: string;
  tz: string;
  userId: string;
  canDelete: boolean;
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
    row.scrollTo({
      left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2,
      behavior,
    });
  };

  useEffect(() => {
    const active =
      chipsRef.current?.querySelector<HTMLElement>("[data-active]");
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
    ...stages
      .filter((s) => s.kind === "open")
      .map((s) => ({ key: stageSlug(s.name), label: s.name })),
  ];

  const setFilter = (key: string) => {
    const next = new URLSearchParams(params);
    if (key === "all") next.delete("filter");
    else next.set("filter", key);
    startTransition(() => {
      setActiveFilter(key);
      router.replace(`${pathname}${next.size ? `?${next}` : ""}`, {
        scroll: false,
      });
    });
  };

  const visibleOverdue = overdue.filter((i) => matches(i, filter));
  const visibleScheduled = scheduled.filter((i) => matches(i, filter));

  return (
    <>
      <div
        ref={chipsRef}
        className="relative mb-5 flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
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
              <span
                className={cn(
                  "rounded-full px-1.5 text-xs tabular-nums",
                  active ? "bg-black/15" : "bg-muted",
                )}
              >
                {count}
              </span>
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
              <TodoTable
                key={`${dayLabel}-${filter}`}
                items={visibleOverdue}
                slug={slug}
                tz={tz}
                stages={stages}
                canDelete={canDelete}
              />
            </Section>
          )}

          <Section title={dayLabel} count={visibleScheduled.length}>
            {visibleScheduled.length === 0 ? (
              <EmptyState>
                Nothing scheduled{filter !== "all" ? " for this filter" : ""}.
              </EmptyState>
            ) : (
              <TodoTable
                key={`${dayLabel}-${filter}`}
                items={visibleScheduled}
                slug={slug}
                tz={tz}
                stages={stages}
                canDelete={canDelete}
              />
            )}
          </Section>
        </>
      )}
    </>
  );
}

const SKELETON_NAME_WIDTHS = ["w-28", "w-36", "w-24", "w-32", "w-20", "w-28"];

export function TodoSkeleton() {
  const [ref, count] = useFitCount<HTMLTableRowElement>();
  return (
    <section className="mb-6" aria-busy="true" aria-label="Loading to-dos">
      <Skeleton className="mb-2 h-4 w-24" />
      <TableCard>
        <TodoTableHeader />
        <TableBody>
          {Array.from({ length: count }, (_, i) => (
            <TableRow
              key={i}
              ref={i === 0 ? ref : undefined}
              aria-hidden
              className="hover:bg-transparent"
            >
              <TableCell className="py-2.5 pl-4">
                <Skeleton
                  className={`h-3.5 ${SKELETON_NAME_WIDTHS[i % SKELETON_NAME_WIDTHS.length]}`}
                />
                <Skeleton className="mt-1.5 h-3 w-24" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-5 w-24 rounded-md" />
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <Skeleton className="h-3.5 w-40" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-3.5 w-14" />
              </TableCell>
              <TableCell className="pr-3">
                <div className="flex items-center justify-end gap-1">
                  <Skeleton className="h-8 w-14 rounded-md" />
                  <Skeleton className="size-8 rounded-md" />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableCard>
    </section>
  );
}

function TableCard({
  children,
  footer,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card shadow-xs">
      <Table className="min-w-xl table-fixed">{children}</Table>
      {footer}
    </div>
  );
}

function TodoTableHeader() {
  return (
    <TableHeader>
      <TableRow className="bg-muted/50 text-xs hover:bg-muted/50 [&>th]:h-9 [&>th]:font-medium [&>th]:text-muted-foreground">
        <TableHead className="pl-4">Lead</TableHead>
        <TableHead className="w-44">Status</TableHead>
        <TableHead className="hidden md:table-cell">Details</TableHead>
        <TableHead className="w-40">Due</TableHead>
        <TableHead className="w-32 pr-3">
          <span className="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

function Section({
  title,
  count,
  danger,
  children,
}: {
  title: string;
  count: number;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-6">
      <h2
        className={cn(
          "mb-2 flex items-center gap-2 text-xs font-bold tracking-widest uppercase",
          danger ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

function TodoTable({
  items,
  slug,
  tz,
  stages,
  canDelete,
}: {
  items: TodoItem[];
  slug: string;
  tz: string;
  stages: Stage[];
  canDelete: boolean;
}) {
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(DEFAULT_PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages);
  const visible = items.slice((current - 1) * size, current * size);

  return (
    <TableCard
      footer={
        items.length > PAGE_SIZES[0] && (
          <TablePagination
            page={current}
            size={size}
            total={items.length}
            noun="items"
            onPageChange={setPage}
            onSizeChange={(s) => {
              setSize(s);
              setPage(1);
            }}
          />
        )
      }
    >
      <TodoTableHeader />
      <TableBody>
        {visible.map((i) => (
          <TodoRow
            key={`${i.kind}-${i.id}`}
            item={i}
            slug={slug}
            tz={tz}
            stages={stages}
            canDelete={canDelete}
          />
        ))}
      </TableBody>
    </TableCard>
  );
}

function TodoDetail({ item }: { item: TodoItem }) {
  const Icon = item.kind === "task" ? ClipboardCheckIcon : BellIcon;
  return (
    <div className="min-w-0">
      <div
        className={cn(
          "flex min-w-0 items-center gap-1.5",
          item.overdue ? "text-destructive/90" : "text-foreground/90",
        )}
      >
        <Icon className="size-3.5 shrink-0 opacity-70" />
        <span className={cn("truncate", item.done && "line-through")}>
          {item.detail}
        </span>
      </div>
      <div className="truncate pl-5 text-xs text-muted-foreground">
        {item.kind === "task" ? "Task" : "Follow-up"} · {item.note}
      </div>
    </div>
  );
}

function TodoRow({
  item,
  slug,
  tz,
  stages,
  canDelete,
}: {
  item: TodoItem;
  slug: string;
  tz: string;
  stages: Stage[];
  canDelete: boolean;
}) {
  const { pending, run } = useAction();
  const stage = stages.find((s) => s.id === item.stageId);
  const href = item.leadId ? `/p/${slug}/leads/${item.leadId}` : null;

  const snooze = (wall: string | null) =>
    run(() => setFollowUp(slug, item.id, wall));
  const [openedAt, setOpenedAt] = useState(0);
  const todayYmd = toZonedInput(new Date(openedAt), tz).slice(0, 10);
  const inOneHour = toZonedInput(new Date(openedAt + 3600_000), tz);
  const tomorrow = `${addDaysYmd(todayYmd, 1)}T10:00`;
  const nextWeek = `${addDaysYmd(todayYmd, 7)}T10:00`;
  const shortDay = (wall: string) =>
    new Intl.DateTimeFormat("en-IN", {
      timeZone: "UTC",
      weekday: "short",
      day: "numeric",
      month: "short",
    }).format(new Date(`${wall.slice(0, 10)}T00:00:00Z`));

  return (
    <TableRow
      className={cn((pending || item.done) && "opacity-60")}
    >
      <TableCell className="py-2.5 pl-4">
        {href && item.name ? (
          <Link
            href={href}
            className="block truncate font-medium hover:text-primary hover:underline"
          >
            {item.name}
          </Link>
        ) : (
          <span className="block truncate text-muted-foreground">No lead</span>
        )}
        <div className="truncate text-xs text-muted-foreground tabular-nums">
          {item.meta || (item.name ? "No contact info" : "Not linked to a lead")}
        </div>
        <div className="mt-1 md:hidden">
          <TodoDetail item={item} />
        </div>
      </TableCell>

      <TableCell>
        {stage ? (
          <StageBadge stage={stage} />
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>

      <TableCell className="hidden max-w-0 md:table-cell">
        <TodoDetail item={item} />
      </TableCell>

      <TableCell
        className={cn(
          "truncate tabular-nums",
          item.overdue ? "font-medium text-destructive" : "text-foreground/80",
        )}
      >
        {item.time}
      </TableCell>

      <TableCell className="pr-3">
        <div className="flex items-center justify-end gap-1">
          {href && (
            <Button variant="outline" size="sm" asChild>
              <Link href={href}>Open</Link>
            </Button>
          )}
          <DropdownMenu
            onOpenChange={(open) => open && setOpenedAt(Date.now())}
          >
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="More actions"
                className="text-muted-foreground hover:text-foreground"
              >
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              {item.kind === "follow_up" ? (
                <>
                  <DropdownMenuLabel>Snooze until</DropdownMenuLabel>
                  <DropdownMenuItem
                    className="py-1.5"
                    onSelect={() => snooze(inOneHour)}
                  >
                    <AlarmClockIcon className="text-muted-foreground" /> In 1
                    hour
                    <DropdownMenuShortcut className="tracking-normal tabular-nums">
                      {timeLabel(inOneHour.slice(11))}
                    </DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="py-1.5"
                    onSelect={() => snooze(tomorrow)}
                  >
                    <SunriseIcon className="text-muted-foreground" /> Tomorrow
                    morning
                    <DropdownMenuShortcut className="tracking-normal tabular-nums">
                      {timeLabel("10:00")}
                    </DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="py-1.5"
                    onSelect={() => snooze(nextWeek)}
                  >
                    <CalendarDaysIcon className="text-muted-foreground" /> Next
                    week
                    <DropdownMenuShortcut className="tracking-normal">
                      {shortDay(nextWeek)}
                    </DropdownMenuShortcut>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="py-1.5"
                    onSelect={() => snooze(null)}
                  >
                    <CircleCheckIcon className="text-success" /> Mark follow-up
                    done
                  </DropdownMenuItem>
                </>
              ) : (
                <>
                  <DropdownMenuItem
                    className="py-1.5"
                    onSelect={() =>
                      run(() => toggleTask(slug, item.id, !item.done))
                    }
                  >
                    {item.done ? (
                      <>
                        <RotateCcwIcon className="text-muted-foreground" />{" "}
                        Reopen task
                      </>
                    ) : (
                      <>
                        <CircleCheckIcon className="text-success" /> Mark task
                        done
                      </>
                    )}
                  </DropdownMenuItem>
                  {(canDelete || item.leadId) && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="py-1.5"
                        variant="destructive"
                        onSelect={() => run(() => deleteTask(slug, item.id))}
                      >
                        <Trash2Icon /> Delete task
                      </DropdownMenuItem>
                    </>
                  )}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
  );
}
