import { io } from "next/cache";
import { dbError } from "@/lib/errors";
import {
  ActivityIcon,
  CalendarXIcon,
  ClipboardListIcon,
  UserCheckIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ActiveFilters, FilterButton } from "@/components/crm/filter-bar";
import { NavTransitionProvider } from "@/components/crm/nav-transition";
import { PageHeader } from "@/components/crm/page-header";
import { RefreshButton } from "@/components/crm/refresh-button";
import { EmptyState, Panel } from "@/components/crm/panel";
import { StatCard } from "@/components/crm/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import { addDaysYmd, RANGE_OPTIONS, resolveRange, ymdInTz } from "@/lib/dates";
import { getLookups, getProjectContext } from "@/lib/project";
import { percent } from "@/lib/utils";
import { ConversionList, SourceBreakdown } from "./breakdown";
import { DonutChart, type Slice, StageChart, TrendChart } from "./charts";
import { NEUTRAL, SERIES, STATUS } from "./palette";
import { ReportsBody, ReportsBodySkeleton } from "./reports-loading";
import { buildTrend } from "./trend";

export const metadata: Metadata = { title: "Reports" };

type Params = Promise<{ slug: string }>;
type Search = Promise<Record<string, string | undefined>>;

type Row = { name: string; count: number; converted: number };
type Report = {
  total_leads: number;
  converted: number;
  total_contacts: number;
  appointments: number;
  no_show: number;
  completed: number;
  funnel: { name: string; color: string; kind: string; count: number }[];
  sources: Row[];
  team: Row[];
  daily: { day: string; count: number; converted: number }[];
};

export default function ReportsPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <Reports params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Reports({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getProjectContext(slug);
  const lookupsPromise = getLookups(slug);
  await io();
  const now = new Date();
  const range = resolveRange(sp.range, ctx.tz, now);

  const { data, error } = await ctx.supabase.rpc("report_stats", {
    p_project: ctx.project.id,
    p_from: range.from?.toISOString() ?? null,
    p_to: range.to?.toISOString() ?? null,
    p_branch: sp.branch ?? null,
    p_source: sp.source ?? null,
    p_service: sp.service ?? null,
    p_assigned: sp.assigned ?? null,
  });
  const r = data as Report | null;
  const lookups = await lookupsPromise;

  const filters = [
    ...(lookups.multiBranch
      ? [
          {
            key: "branch",
            label: "Branch",
            allLabel: "All branches",
            options: lookups.branches.map((b) => ({
              value: b.id,
              label: b.name,
            })),
          },
        ]
      : []),
    ...(ctx.isAgent
      ? []
      : [
          {
            key: "assigned",
            label: "Team member",
            allLabel: "Everyone",
            options: lookups.members.map((m) => ({
              value: m.user_id,
              label: m.profile?.full_name || m.profile?.email || "Unknown",
            })),
          },
        ]),
    {
      key: "source",
      label: "Source",
      allLabel: "All sources",
      options: lookups.sources.map((s) => ({ value: s.id, label: s.name })),
    },
    {
      key: "service",
      label: "Service",
      allLabel: "All services",
      options: lookups.services.map((s) => ({ value: s.id, label: s.name })),
    },
    {
      key: "range",
      label: "Date range",
      allLabel: "All time",
      options: RANGE_OPTIONS.filter((o) => o.value !== "all").map((o) => ({
        ...o,
      })),
    },
  ];

  return (
    <NavTransitionProvider>
      <PageHeader
        title="Reports & Analytics"
        actions={
          <>
            <RefreshButton />
            <FilterButton filters={filters} />
          </>
        }
      />
      <ActiveFilters filters={filters} className="-mt-1 mb-4 flex-wrap" />
      <ReportsBody>
        {error || !r ? (
          <EmptyState>
            Couldn&apos;t load the report.{" "}
            {error ? dbError(error) : "Please try again."}
          </EmptyState>
        ) : (
          <ReportContent r={r} ctx={ctx} lookups={lookups} range={range} now={now} />
        )}
      </ReportsBody>
    </NavTransitionProvider>
  );
}

function ReportContent({
  r,
  ctx,
  lookups,
  range,
  now,
}: {
  r: Report;
  ctx: Awaited<ReturnType<typeof getProjectContext>>;
  lookups: Awaited<ReturnType<typeof getLookups>>;
  range: ReturnType<typeof resolveRange>;
  now: Date;
}) {
  const trend = buildTrend(
    r.daily,
    range.from ? ymdInTz(range.from, ctx.tz) : null,
    range.to ? addDaysYmd(ymdInTz(range.to, ctx.tz), -1) : ymdInTz(now, ctx.tz),
  );
  const otherAppointments = Math.max(
    0,
    r.appointments - r.completed - r.no_show,
  );
  const appointmentSlices: Slice[] = [
    {
      key: "completed",
      name: "Completed",
      value: r.completed,
      color: STATUS.good,
    },
    {
      key: "noshow",
      name: "No-show",
      value: r.no_show,
      color: STATUS.critical,
    },
    {
      key: "other",
      name: "Scheduled & other",
      value: otherAppointments,
      color: NEUTRAL,
    },
  ];

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total leads"
          value={r.total_leads.toLocaleString()}
          hint="In selected scope"
          icon={ClipboardListIcon}
          tone="primary"
        />
        <StatCard
          label="Conversion rate"
          value={percent(r.converted, r.total_leads)}
          hint={`${r.converted.toLocaleString()} of ${r.total_leads.toLocaleString()} leads converted`}
          icon={ActivityIcon}
          tone="success"
        />
        <StatCard
          label="No-show rate"
          value={percent(r.no_show, r.appointments)}
          hint={`${r.no_show} of ${r.appointments} appointments`}
          icon={CalendarXIcon}
          tone="warning"
        />
        <StatCard
          label={`New ${ctx.project.contact_label.toLowerCase()}`}
          value={r.total_contacts.toLocaleString()}
          hint="Added in this period"
          icon={UserCheckIcon}
          tone="info"
        />
      </div>

      <Panel
        title="Leads over time"
        className="mb-4"
        action={
          trend.points.length > 0 && (
            <span className="text-xs text-muted-foreground">
              {GRAIN_LABEL[trend.grain]} ·{" "}
              <span className="font-medium text-foreground tabular-nums">
                {r.total_leads.toLocaleString()}
              </span>{" "}
              leads ·{" "}
              <span className="font-medium text-foreground tabular-nums">
                {r.converted.toLocaleString()}
              </span>{" "}
              converted
            </span>
          )
        }
      >
        {trend.points.length === 0 ? (
          <EmptyState>No leads in this scope.</EmptyState>
        ) : (
          <TrendChart data={trend.points} grain={trend.grain} />
        )}
      </Panel>

      <div className="mb-4 grid gap-4 lg:grid-cols-5">
        <Panel
          title="Pipeline by stage"
          className="lg:col-span-3"
          action={<PanelNote>{r.total_leads.toLocaleString()} leads</PanelNote>}
        >
          {r.funnel.length === 0 ? (
            <EmptyState>No pipeline stages yet.</EmptyState>
          ) : (
            <StageChart stages={r.funnel} total={r.total_leads} />
          )}
        </Panel>

        <Panel
          title="Appointment outcomes"
          className="flex flex-col lg:col-span-2"
          bodyClassName="flex flex-1 items-center"
          action={
            <PanelNote>
              {percent(r.completed, r.appointments)} completed
            </PanelNote>
          }
        >
          {r.appointments === 0 ? (
            <EmptyState className="w-full">No appointments in this scope.</EmptyState>
          ) : (
            <DonutChart slices={appointmentSlices} centerLabel="appointments" size={176} className="w-full" />
          )}
        </Panel>
      </div>

      <Panel
        title="Lead sources"
        className="mb-4"
        action={<PanelNote>{r.sources.length} sources</PanelNote>}
      >
        {r.sources.length === 0 ? (
          <EmptyState>No leads in this scope.</EmptyState>
        ) : (
          <SourceBreakdown
            {...sourceBreakdown(
              r.sources,
              lookups.sources.map((s) => s.name),
            )}
          />
        )}
      </Panel>

      <Panel
        title="Team performance"
        action={<PanelNote>{r.team.length} members</PanelNote>}
      >
        {r.team.length === 0 ? (
          <EmptyState>No leads in this scope.</EmptyState>
        ) : (
          <ConversionList
            rows={r.team}
            label="Team member"
            noun="team members"
          />
        )}
      </Panel>
    </>
  );
}

const GRAIN_LABEL = { day: "Daily", week: "Weekly", month: "Monthly" } as const;
const MAX_SLICES = 7;

function PanelNote({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-xs text-muted-foreground tabular-nums">
      {children}
    </span>
  );
}

function sourceBreakdown(rows: Row[], names: string[]) {
  const slot = new Map(names.map((n, i) => [n, i]));
  const shown = rows.length > MAX_SLICES ? rows.slice(0, MAX_SLICES - 1) : rows;
  const own = (name: string) => {
    const i = slot.get(name);
    return i !== undefined && i < SERIES.length ? i : undefined;
  };
  const taken = new Set(shown.map((r) => own(r.name)));
  const free = SERIES.map((_, i) => i).filter((i) => !taken.has(i));
  const groupOf = new Map<string, string>();
  const slices: Slice[] = shown.map((r) => {
    const i = own(r.name) ?? free.shift()!;
    groupOf.set(r.name, `src${i}`);
    return {
      key: `src${i}`,
      name: r.name,
      value: r.count,
      color: SERIES[i],
    };
  });
  const rest = rows.filter((r) => !groupOf.has(r.name));
  if (rest.length) {
    const count = rest.reduce((s, r) => s + r.count, 0);
    slices.push({
      key: "other",
      name: `Other (${rest.length})`,
      value: count,
      color: NEUTRAL,
    });
  }
  return {
    slices,
    rows: rows.map((r) => ({ ...r, group: groupOf.get(r.name) ?? "other" })),
  };
}

function ReportsSkeleton() {
  return (
    <div className="space-y-4 pt-3">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-20 rounded-lg" />
      <ReportsBodySkeleton />
    </div>
  );
}
