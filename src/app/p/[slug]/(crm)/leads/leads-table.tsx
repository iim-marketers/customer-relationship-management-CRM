"use client";

import { InboxIcon, RepeatIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useNavTransition } from "@/components/crm/nav-transition";
import { NoResults } from "@/components/crm/no-results";
import { EmptyState } from "@/components/crm/panel";
import { SortableHead } from "@/components/crm/sortable-head";
import { TablePagination } from "@/components/crm/table-pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fmt } from "@/lib/dates";
import type { ClientLookups } from "@/lib/project";
import type { SortState } from "@/lib/sorting";
import type { Lead } from "@/lib/types";
import { LeadActionsMenu } from "./lead-actions-menu";
import { LeadStageMenu } from "./lead-stage-menu";
import { activityState, FollowUpChip, MemberAvatar, TintChip } from "./lead-ui";
import { SkeletonRows, TableSkeleton } from "./leads-loading";

export function LeadsTable({
  slug,
  tz,
  lookups,
  leads,
  page,
  pageSize,
  defaultPageSize,
  total,
  pathname,
  searchParams,
  sort,
  canDelete,
  nowIso,
  todayEndIso,
}: {
  slug: string;
  tz: string;
  lookups: ClientLookups;
  leads: Lead[];
  page: number;
  pageSize: number;
  defaultPageSize: number;
  total: number;
  pathname: string;
  searchParams: Record<string, string | undefined>;
  sort: SortState;
  canDelete: boolean;
  nowIso: string;
  todayEndIso: string;
}) {
  const router = useRouter();
  const [pending] = useNavTransition();
  if (pending && leads.length === 0) return <TableSkeleton />;
  if (leads.length === 0)
    return (
      <NoResults
        noun="leads"
        filterKeys={["stage", "due", "branch", "assigned", "source", "service", "range"]}
        keep={["view", "sort", "dir", "size"]}
        empty={
          <EmptyState icon={InboxIcon} title="No leads yet">
            Add a lead or import a list to start building your pipeline.
          </EmptyState>
        }
      />
    );

  const sortProps = { sort, pathname, searchParams };

  return (
    <div aria-busy={pending || undefined} className="overflow-hidden rounded-lg border bg-card shadow-xs">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 text-xs hover:bg-muted/50 [&>th]:h-9 [&>th]:font-medium [&>th]:text-muted-foreground">
            <SortableHead
              label="Lead"
              sortKey="name"
              className="pl-4"
              {...sortProps}
            />
            <SortableHead label="Status" sortKey="stage" {...sortProps} />
            <TableHead>Source</TableHead>
            {lookups.multiBranch && (
              <TableHead className="hidden xl:table-cell">Branch</TableHead>
            )}
            <TableHead>Assigned</TableHead>
            <SortableHead
              label="Follow-up"
              sortKey="follow_up"
              {...sortProps}
            />
            <SortableHead
              label="Created"
              sortKey="created"
              firstDir="desc"
              align="right"
              className="text-right"
              {...sortProps}
            />
            <TableHead className="w-12 pr-3">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pending ? <SkeletonRows /> : leads.map((l) => {
            const href = `/p/${slug}/leads/${l.id}`;
            const source = lookups.sources.find((s) => s.id === l.source_id);
            const member = lookups.members.find((m) => m.id === l.assigned_to);
            const service = lookups.services.find(
              (s) => s.id === l.service_id,
            )?.name;
            const branch = lookups.branches.find(
              (b) => b.id === l.branch_id,
            )?.name;
            return (
              <TableRow
                key={l.id}
                className="cursor-pointer"
                onClick={(e) => {
                  if (
                    !e.currentTarget.contains(e.target as Node) ||
                    (e.target as HTMLElement).closest(
                      "a,button,[role=menuitem]",
                    )
                  )
                    return;
                  router.push(href);
                }}
              >
                <TableCell className="max-w-64 py-2.5 pl-4">
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={href}
                      className="truncate font-medium hover:text-primary hover:underline"
                    >
                      {l.name}
                    </Link>
                    {l.enquiry_count > 1 && (
                      <span
                        title={`${l.enquiry_count} enquiries`}
                        className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-warning"
                      >
                        <RepeatIcon className="size-3" />
                        {l.enquiry_count}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-muted-foreground tabular-nums">
                    {[l.phone ?? l.email].filter(Boolean).join(" · ") ||
                      "No contact info"}
                  </div>
                </TableCell>
                <TableCell>
                  <LeadStageMenu
                    slug={slug}
                    tz={tz}
                    lead={l}
                    stages={lookups.stages}
                  />
                </TableCell>
                <TableCell className="max-w-36">
                  {source ? (
                    <TintChip id={source.id}>{source.name}</TintChip>
                  ) : (
                    <Dash />
                  )}
                </TableCell>
                {lookups.multiBranch && (
                  <TableCell className="hidden max-w-40 truncate text-muted-foreground xl:table-cell">
                    {branch ?? <Dash />}
                  </TableCell>
                )}
                <TableCell>
                  {member ? (
                    <span className="flex items-center gap-2">
                      <MemberAvatar member={member} className="ring-0" />
                      <span className="truncate">{member.name}</span>
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Unassigned
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <FollowUpChip
                    lead={l}
                    state={activityState(l, nowIso, todayEndIso)}
                    tz={tz}
                    hideNoneIcon
                  />
                </TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">
                  {fmt.date(l.created_at, tz)}
                </TableCell>
                <TableCell className="pr-3 text-right">
                  <LeadActionsMenu
                    slug={slug}
                    tz={tz}
                    lookups={lookups}
                    lead={l}
                    canDelete={canDelete}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {!pending && (
        <TablePagination
          pathname={pathname}
          searchParams={searchParams}
          page={page}
          size={pageSize}
          defaultSize={defaultPageSize}
          total={total}
          noun="leads"
        />
      )}
    </div>
  );
}

function Dash() {
  return <span className="text-muted-foreground">—</span>;
}
