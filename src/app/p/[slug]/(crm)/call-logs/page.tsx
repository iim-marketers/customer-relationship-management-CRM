import { io } from "next/cache";
import { dbError } from "@/lib/errors";
import { pageWindow } from "@/lib/pagination";
import { parseSort } from "@/lib/sorting";
import {
  MessageSquareTextIcon,
  PhoneCallIcon,
  PhoneIcon,
  PhoneIncomingIcon,
  PhoneOutgoingIcon,
  PlayIcon,
  RepeatIcon,
  RotateCwIcon,
  TriangleAlertIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CallBadge } from "@/components/crm/badges";
import { ActiveFilters, FilterBar } from "@/components/crm/filter-bar";
import { NavTransitionProvider } from "@/components/crm/nav-transition";
import { NoResults } from "@/components/crm/no-results";
import { PageHeader } from "@/components/crm/page-header";
import { RefreshButton } from "@/components/crm/refresh-button";
import { TablePagination } from "@/components/crm/table-pagination";
import { SortableHead } from "@/components/crm/sortable-head";
import { EmptyState } from "@/components/crm/panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { fmt, formatDuration, RANGE_OPTIONS, resolveRange, toZonedInput } from "@/lib/dates";
import { clientLookups, getLookups, getProjectContext } from "@/lib/project";
import { recordingLinks } from "@/lib/recordings";
import { MIN_SEARCH_LENGTH, callSearchFilter, cleanSearchTerm, contactSearchFilter } from "@/lib/search";
import type { CallLog } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CallLogDialog } from "./call-log-dialog";
import { CallsBody, CallsRows, CallsTableSkeleton, HideWhileLoading } from "./call-logs-loading";
import { CallRowActions } from "./call-row-actions";

export const metadata: Metadata = { title: "Call Logs" };

type Params = Promise<{ slug: string }>;
type Search = Promise<Record<string, string | undefined>>;

const CALL_SORTS = ["contact", "type", "status", "handled", "duration", "date"] as const;
const STATUSES = ["answered", "missed", "busy", "failed"] as const;
const DIRECTIONS = ["incoming", "outgoing"] as const;
const CALL_FILTER_KEYS = ["status", "direction", "branch", "range"];

export default function CallLogsPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 pt-3">
          <Skeleton className="h-10 w-64" />
          <CallsTableSkeleton />
        </div>
      }
    >
      <CallLogs params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CallLogs({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getProjectContext(slug);
  const lookupsPromise = getLookups(slug);
  await io();
  const now = new Date();
  const range = resolveRange(sp.range, ctx.tz, now);
  const { page, size, from, to } = pageWindow(sp);
  const sort = parseSort(sp, CALL_SORTS, { key: "date", dir: "desc" });
  const sortColumn = { contact: "contact_name", type: "direction", status: "status", handled: "handled_by", duration: "duration_seconds", date: "called_at" }[sort.key];

  let query = ctx.supabase
    .from("call_logs")
    .select(
      "id, lead_id, contact_id, contact_name, phone, phone_key, direction, status, agent_status, handled_by, branch_id, duration_seconds, recording_url, recording_path, remarks, called_at",
      { count: "exact" },
    )
    .eq("project_id", ctx.project.id)
    .order(sortColumn, { ascending: sort.ascending, nullsFirst: false })
    .order("called_at", { ascending: false })
    .range(from, to);
  if (sp.status && (STATUSES as readonly string[]).includes(sp.status)) query = query.eq("status", sp.status);
  if (sp.direction && (DIRECTIONS as readonly string[]).includes(sp.direction)) query = query.eq("direction", sp.direction);
  if (sp.branch) query = query.eq("branch_id", sp.branch);
  if (range.from) query = query.gte("called_at", range.from.toISOString());
  if (range.to) query = query.lt("called_at", range.to.toISOString());
  const term = cleanSearchTerm(sp.q);
  if (term.length >= MIN_SEARCH_LENGTH) {
    const filter = contactSearchFilter(term);
    const [{ data: leadHits }, { data: contactHits }] = await Promise.all([
      ctx.supabase.from("leads").select("id").eq("project_id", ctx.project.id).or(filter).limit(200),
      ctx.supabase.from("contacts").select("id").eq("project_id", ctx.project.id).or(filter).limit(200),
    ]);
    query = query.or(
      callSearchFilter(
        term,
        (leadHits ?? []).map((r) => r.id),
        (contactHits ?? []).map((r) => r.id),
      ),
    );
  }

  const { data, count, error } = await query;
  const calls = (data ?? []) as CallLog[];
  const total = count ?? 0;
  const keys = [...new Set(calls.map((c) => c.phone_key).filter((k): k is string => !!k && k.length >= 7))];
  const [lookups, recordings, { data: keyRows }] = await Promise.all([
    lookupsPromise,
    recordingLinks(ctx.supabase, calls),
    keys.length
      ? ctx.supabase.from("call_logs").select("phone_key").eq("project_id", ctx.project.id).in("phone_key", keys).limit(5000)
      : Promise.resolve({ data: [] as { phone_key: string }[] }),
  ]);
  const callCounts = new Map<string, number>();
  for (const r of keyRows ?? []) callCounts.set(r.phone_key, (callCounts.get(r.phone_key) ?? 0) + 1);
  const branchName = (id: string | null) => lookups.branches.find((b) => b.id === id)?.name ?? "—";
  const base = `/p/${slug}`;
  const sortProps = { sort: { key: sort.key, dir: sort.dir }, pathname: `${base}/call-logs`, searchParams: sp };

  const filters = [
    { key: "status", label: "Status", allLabel: "All statuses", options: STATUSES.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) })) },
    { key: "direction", label: "Type", allLabel: "All types", options: DIRECTIONS.map((d) => ({ value: d, label: d[0].toUpperCase() + d.slice(1) })) },
    ...(lookups.multiBranch
      ? [{ key: "branch", label: "Branch", allLabel: "All branches", options: lookups.branches.map((b) => ({ value: b.id, label: b.name })) }]
      : []),
    { key: "range", label: "Date range", allLabel: "All time", options: RANGE_OPTIONS.filter((o) => o.value !== "all").map((o) => ({ ...o })) },
  ];

  const logCall = (
    <CallLogDialog
      slug={slug}
      projectId={ctx.project.id}
      lookups={clientLookups(lookups)}
      tz={ctx.tz}
      defaultWhen={toZonedInput(now, ctx.tz)}
      trigger={
        <Button>
          <PhoneCallIcon /> Log call
        </Button>
      }
    />
  );

  return (
    <NavTransitionProvider>
      <PageHeader
        title="Call Logs"
        description={`${total} ${total === 1 ? "call" : "calls"} · ${range.label}`}
        actions={
          <>
            {logCall}
            <RefreshButton />
          </>
        }
        search={<FilterBar filters={filters} keep={["q"]} live placeholder="Search name, phone or email…" />}
      />
      <ActiveFilters filters={filters} keep={["q"]} className="-mt-1 mb-4 flex-wrap" />

      <CallsBody empty={calls.length === 0} showBranch={lookups.multiBranch}>
        {error ? (
          <EmptyState
            icon={TriangleAlertIcon}
            tone="destructive"
            title="Couldn't load calls"
            action={
              <Button variant="outline" asChild>
                <Link href={`${base}/call-logs`}>
                  <RotateCwIcon /> Try again
                </Link>
              </Button>
            }
          >
            {dbError(error)}
          </EmptyState>
        ) : calls.length === 0 ? (
          <NoResults
            noun="calls"
            filterKeys={CALL_FILTER_KEYS}
            keep={["sort", "dir", "size"]}
            hint={term ? undefined : `Try a different status, type${lookups.multiBranch ? ", branch" : ""} or date range.`}
            empty={
              <EmptyState icon={PhoneIcon} title="No calls logged yet" action={logCall}>
                Log a call to keep its recording and remarks in one place. Calls are linked automatically to the lead or {ctx.project.contact_label.toLowerCase().replace(/s$/, "")} with the same number.
              </EmptyState>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortableHead label="Contact" sortKey="contact" className="pl-4" {...sortProps} />
                  <SortableHead label="Type" sortKey="type" {...sortProps} />
                  <SortableHead label="Status" sortKey="status" {...sortProps} />
                  <SortableHead label="Handled by" sortKey="handled" {...sortProps} />
                  {lookups.multiBranch && <TableHead>Branch</TableHead>}
                  <SortableHead label="Duration" sortKey="duration" firstDir="desc" className="text-right" {...sortProps} />
                  <SortableHead label="Date" sortKey="date" firstDir="desc" {...sortProps} />
                  <TableHead className="pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                <CallsRows showBranch={lookups.multiBranch}>
                  {calls.map((c) => {
                    const name = c.contact_name || c.phone;
                    const href = `${base}/call-logs/${c.id}`;
                    const repeats = (c.phone_key && callCounts.get(c.phone_key)) || 1;
                    const DirectionIcon = c.direction === "incoming" ? PhoneIncomingIcon : PhoneOutgoingIcon;
                    const recording = recordings.get(c.id);
                    const notLead = !c.lead_id && !c.contact_id;
                    return (
                      <TableRow key={c.id} className={cn(notLead && "bg-amber-500/4 hover:bg-amber-500/8")}>
                        <TableCell className={cn("max-w-56 py-2.5 pl-4", notLead && "shadow-[inset_3px_0_0_var(--color-amber-500)]")}>
                          <div className="flex items-center gap-1.5">
                            <Link href={href} className="truncate font-medium hover:text-primary hover:underline">
                              {name}
                            </Link>
                            {repeats > 1 && (
                              <span title={`${repeats} calls with this number`} className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-warning">
                                <RepeatIcon className="size-3" />
                                {repeats}
                              </span>
                            )}
                          </div>
                          {(c.contact_name || notLead) && (
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              {c.contact_name && <span className="tabular-nums">{c.phone}</span>}
                              {notLead && (
                                <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1 py-px text-[10px] leading-none font-medium text-amber-600 dark:text-amber-400">
                                  Not a lead
                                </span>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-1.5 capitalize">
                            <DirectionIcon className="size-3.5 text-muted-foreground" />
                            {c.direction}
                          </span>
                        </TableCell>
                        <TableCell>
                          <CallBadge status={c.status} />
                        </TableCell>
                        <TableCell className="max-w-44">
                          <div className="truncate">{c.handled_by ?? "—"}</div>
                          {c.agent_status && <div className="truncate text-xs text-muted-foreground capitalize">{c.agent_status.toLowerCase()}</div>}
                        </TableCell>
                        {lookups.multiBranch && <TableCell className="max-w-40 truncate text-muted-foreground">{branchName(c.branch_id)}</TableCell>}
                        <TableCell className="text-right tabular-nums">{formatDuration(c.duration_seconds)}</TableCell>
                        <TableCell className="text-muted-foreground">{fmt.dateTime(c.called_at, ctx.tz)}</TableCell>
                        <TableCell className="pr-4">
                          <div className="flex items-center justify-end gap-1">
                            {c.remarks && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button variant="ghost" size="icon-sm" aria-label="Remarks">
                                    <MessageSquareTextIcon />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent className="max-w-72 whitespace-pre-wrap">{c.remarks}</TooltipContent>
                              </Tooltip>
                            )}
                            {recording && (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button variant="ghost" size="icon-sm" asChild>
                                    <a href={recording} target="_blank" rel="noopener noreferrer" aria-label="Play recording">
                                      <PlayIcon />
                                    </a>
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>Play recording</TooltipContent>
                              </Tooltip>
                            )}
                            <CallRowActions slug={slug} callId={c.id} hasLead={!notLead} canDelete={ctx.canDelete} />
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </CallsRows>
              </TableBody>
            </Table>
            <HideWhileLoading>
              <TablePagination pathname={`${base}/call-logs`} searchParams={sp} page={page} size={size} total={total} noun="calls" />
            </HideWhileLoading>
          </div>
        )}
      </CallsBody>
    </NavTransitionProvider>
  );
}
