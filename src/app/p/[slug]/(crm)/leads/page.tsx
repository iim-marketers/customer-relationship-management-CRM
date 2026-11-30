import { io } from "next/cache";
import { AlarmClockIcon, CalendarCheckIcon, CircleDashedIcon, KanbanSquareIcon, ListIcon, PlusIcon, UserRoundXIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LeadFormDialog } from "@/components/crm/dialogs/lead-form-dialog";
import { FilterBar } from "@/components/crm/filter-bar";
import { PageHeader } from "@/components/crm/page-header";
import { RefreshButton } from "@/components/crm/refresh-button";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { RANGE_OPTIONS, dayBounds, resolveRange, ymdInTz } from "@/lib/dates";
import { clientLookups, getLookups, getProjectContext, type ProjectContext } from "@/lib/project";
import type { Lead } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LeadsKanban } from "./leads-kanban";
import { LeadsTable } from "./leads-table";

export const metadata: Metadata = { title: "Leads" };

type SP = { view?: string; stage?: string; due?: string; branch?: string; assigned?: string; source?: string; service?: string; range?: string; page?: string };
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SP> };

const PAGE_SIZE = 50;
const KANBAN_LIMIT = 40;
const LEAD_LIST_COLS =
  "id, project_id, name, phone, email, stage_id, source_id, service_id, branch_id, assigned_to, contact_id, notes, follow_up_at, enquiry_count, last_enquiry_at, created_at, updated_at";

export default function LeadsPage(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 pt-3">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-20 rounded-lg" />
          <div className="grid gap-3 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-96 rounded-lg" />
            ))}
          </div>
        </div>
      }
    >
      <Leads {...props} />
    </Suspense>
  );
}

type Clock = { range: { from: Date | null; to: Date | null }; nowIso: string; todayEndIso: string };

function leadQuery(ctx: ProjectContext, sp: SP, clock: Clock, head = false) {
  const { range, nowIso, todayEndIso } = clock;
  let q = ctx.supabase
    .from("leads")
    .select(LEAD_LIST_COLS, { count: "exact", head })
    .eq("project_id", ctx.project.id);
  if (sp.due === "overdue") q = q.is("contact_id", null).lt("follow_up_at", nowIso);
  else if (sp.due === "today") q = q.is("contact_id", null).gte("follow_up_at", nowIso).lt("follow_up_at", todayEndIso);
  else if (sp.due === "none") q = q.is("contact_id", null).is("follow_up_at", null);
  if (sp.branch) q = q.eq("branch_id", sp.branch);
  if (sp.source) q = q.eq("source_id", sp.source);
  if (sp.service) q = q.eq("service_id", sp.service);
  if (sp.assigned === "none") q = q.is("assigned_to", null);
  else if (sp.assigned) q = q.eq("assigned_to", sp.assigned);
  if (range.from) q = q.gte("created_at", range.from.toISOString());
  if (range.to) q = q.lt("created_at", range.to.toISOString());
  return q;
}

async function Leads({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getProjectContext(slug);
  const lookups = await getLookups(slug);
  const cl = clientLookups(lookups);
  const view = sp.view === "list" ? "list" : "kanban";
  await io();
  const now = new Date();
  const range = resolveRange(sp.range, ctx.tz, now);
  const today = dayBounds(ymdInTz(now, ctx.tz), ctx.tz);
  const clock: Clock = { range, nowIso: now.toISOString(), todayEndIso: today.to.toISOString() };

  const filters = (
    <FilterBar
      keep={["view"]}
      filters={[
        { key: "stage", label: "Status", allLabel: "All statuses", options: lookups.stages.map((s) => ({ value: s.id, label: s.name })) },
        { key: "due", label: "Follow-up", allLabel: "Any follow-up", options: DUE_OPTIONS.map(({ value, label }) => ({ value, label })) },
        { key: "branch", label: "Branch", allLabel: "All branches", options: lookups.branches.map((b) => ({ value: b.id, label: b.name })) },
        {
          key: "assigned",
          label: "Assigned to",
          allLabel: "Everyone",
          options: [{ value: "none", label: "Unassigned" }, ...cl.members.map((m) => ({ value: m.id, label: m.name }))],
        },
        { key: "source", label: "Source", allLabel: "All sources", options: lookups.sources.map((s) => ({ value: s.id, label: s.name })) },
        { key: "service", label: "Service", allLabel: "All services", options: lookups.services.map((s) => ({ value: s.id, label: s.name })) },
        { key: "range", label: "Date range", allLabel: "All time", options: RANGE_OPTIONS.filter((o) => o.value !== "all") },
      ]}
    />
  );

  const qs = (patch: Partial<SP>) => {
    const next = new URLSearchParams(Object.entries({ ...sp, ...patch }).filter(([, v]) => v) as [string, string][]);
    return `?${next}`;
  };

  const countOf = async (patch: Partial<SP>) => {
    let q = leadQuery(ctx, { ...sp, ...patch }, clock, true);
    if (sp.stage) q = q.eq("stage_id", sp.stage);
    return (await q).count ?? 0;
  };
  const counts = Promise.all([countOf({ due: "overdue" }), countOf({ due: "today" }), countOf({ due: "none" }), countOf({ assigned: "none" })]);

  let body: React.ReactNode;
  let total = 0;

  if (view === "kanban") {
    const stages = sp.stage ? lookups.stages.filter((s) => s.id === sp.stage) : lookups.stages;
    const columns = await Promise.all(
      stages.map(async (stage) => {
        const { data, count } = await leadQuery(ctx, sp, clock)
          .eq("stage_id", stage.id)
          .order("created_at", { ascending: false }).limit(KANBAN_LIMIT);
        return { stage, leads: (data ?? []) as Lead[], count: count ?? 0 };
      }),
    );
    total = columns.reduce((n, c) => n + c.count, 0);
    body = (
      <LeadsKanban
        slug={slug}
        tz={ctx.tz}
        lookups={cl}
        columns={columns}
        canDelete={ctx.canDelete}
        limit={KANBAN_LIMIT}
        nowIso={clock.nowIso}
        todayEndIso={clock.todayEndIso}
      />
    );
  } else {
    const page = Math.max(1, Number(sp.page) || 1);
    let q = leadQuery(ctx, sp, clock);
    if (sp.stage) q = q.eq("stage_id", sp.stage);
    const { data, count } = await q.order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
    total = count ?? 0;
    body = (
      <LeadsTable
        slug={slug}
        tz={ctx.tz}
        lookups={cl}
        leads={(data ?? []) as Lead[]}
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        prevHref={qs({ page: String(page - 1) })}
        nextHref={qs({ page: String(page + 1) })}
        nowIso={clock.nowIso}
        todayEndIso={clock.todayEndIso}
      />
    );
  }

  const [overdue, dueToday, noFollowUp, unassigned] = await counts;
  const quick = [
    { ...DUE_OPTIONS[0], n: overdue, active: sp.due === "overdue", href: qs({ due: sp.due === "overdue" ? undefined : "overdue", page: undefined }) },
    { ...DUE_OPTIONS[1], n: dueToday, active: sp.due === "today", href: qs({ due: sp.due === "today" ? undefined : "today", page: undefined }) },
    { ...DUE_OPTIONS[2], n: noFollowUp, active: sp.due === "none", href: qs({ due: sp.due === "none" ? undefined : "none", page: undefined }) },
    {
      value: "unassigned",
      label: "Unassigned",
      icon: UserRoundXIcon,
      tone: "text-muted-foreground",
      n: unassigned,
      active: sp.assigned === "none",
      href: qs({ assigned: sp.assigned === "none" ? undefined : "none", page: undefined }),
    },
  ];

  return (
    <>
      <PageHeader
        title="Pipeline"
        description={`${total.toLocaleString("en-IN")} ${range.key === "all" ? "" : `${range.label.toLowerCase()} · `}leads`}
        search={filters}
        actions={
          <>
            <LeadFormDialog
              slug={ctx.project.slug}
              tz={ctx.tz}
              lookups={cl}
              defaultStageId={sp.stage}
              trigger={
                <Button>
                  <PlusIcon /> New lead
                </Button>
              }
            />
            <ViewSwitcher view={view} qs={qs} />
          </>
        }
        className="mb-3"
      />
      <nav aria-label="Quick filters" className="-mx-3 mb-3 flex gap-2 overflow-x-auto px-3 sm:-mx-4 sm:px-4 lg:-mx-6 lg:px-6">
        {quick.map((c) => (
          <Link
            key={c.value}
            href={c.href}
            scroll={false}
            aria-pressed={c.active}
            className={cn(
              "flex h-7 shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 text-xs font-medium text-foreground/80 shadow-xs transition hover:border-primary/40 hover:text-foreground",
              c.active && "border-primary bg-primary/10 text-primary hover:border-primary hover:text-primary",
            )}
          >
            <c.icon className={cn("size-3.5", !c.active && c.tone)} />
            {c.label}
            <span
              className={cn(
                "rounded-full bg-muted px-1.5 text-[11px] font-semibold tabular-nums",
                c.active && "bg-primary text-primary-foreground",
                !c.active && c.n > 0 && c.value === "overdue" && "bg-destructive/12 text-destructive",
              )}
            >
              {c.n.toLocaleString("en-IN")}
            </span>
          </Link>
        ))}
      </nav>
      {body}
    </>
  );
}

const DUE_OPTIONS = [
  { value: "overdue", label: "Overdue", icon: AlarmClockIcon, tone: "text-destructive" },
  { value: "today", label: "Due today", icon: CalendarCheckIcon, tone: "text-warning" },
  { value: "none", label: "No follow-up", icon: CircleDashedIcon, tone: "text-muted-foreground" },
];

function ViewSwitcher({ view, qs }: { view: "kanban" | "list"; qs: (p: Partial<SP>) => string }) {
  const views = [
    { key: "kanban", label: "Kanban", icon: KanbanSquareIcon },
    { key: "list", label: "List", icon: ListIcon },
  ] as const;
  return (
    <>
      <RefreshButton />
      <div className="flex rounded-md border bg-card">
        {views.map((v, i) => (
          <Link
            key={v.key}
            href={qs({ view: v.key === "kanban" ? undefined : v.key, page: undefined })}
            aria-label={`${v.label} view`}
            title={v.label}
            className={cn(
              "grid h-8 w-9 place-items-center text-muted-foreground transition hover:bg-muted hover:text-foreground",
              i > 0 && "border-l",
              view === v.key && "bg-secondary text-foreground",
            )}
          >
            <v.icon className="size-4" />
          </Link>
        ))}
      </div>
    </>
  );
}
