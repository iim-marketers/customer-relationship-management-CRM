"use client";

import { ChevronLeftIcon, ChevronRightIcon, RepeatIcon, SearchXIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { StageBadge } from "@/components/crm/badges";
import { EmptyState } from "@/components/crm/panel";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmt } from "@/lib/dates";
import type { ClientLookups } from "@/lib/project";
import type { Lead } from "@/lib/types";
import { activityState, FollowUpChip, MemberAvatar, TintChip } from "./lead-ui";

export function LeadsTable({
  slug,
  tz,
  lookups,
  leads,
  page,
  pageSize,
  total,
  prevHref,
  nextHref,
  nowIso,
  todayEndIso,
}: {
  slug: string;
  tz: string;
  lookups: ClientLookups;
  leads: Lead[];
  page: number;
  pageSize: number;
  total: number;
  prevHref: string;
  nextHref: string;
  nowIso: string;
  todayEndIso: string;
}) {
  const router = useRouter();
  if (leads.length === 0)
    return (
      <EmptyState icon={SearchXIcon} className="py-16">
        <div className="font-medium text-foreground">No leads found</div>
        <div className="mt-1">Try removing a filter or widening the date range.</div>
      </EmptyState>
    );

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);

  return (
    <div className="overflow-hidden rounded-lg border bg-card shadow-xs">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 text-xs hover:bg-muted/50 [&>th]:h-9 [&>th]:font-medium [&>th]:text-muted-foreground">
            <TableHead className="pl-4">Lead</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Source</TableHead>
            <TableHead className="hidden xl:table-cell">Branch</TableHead>
            <TableHead>Assigned</TableHead>
            <TableHead>Follow-up</TableHead>
            <TableHead className="pr-4 text-right">Created</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((l) => {
            const href = `/p/${slug}/leads/${l.id}`;
            const source = lookups.sources.find((s) => s.id === l.source_id);
            const member = lookups.members.find((m) => m.id === l.assigned_to);
            const service = lookups.services.find((s) => s.id === l.service_id)?.name;
            const branch = lookups.branches.find((b) => b.id === l.branch_id)?.name;
            return (
              <TableRow
                key={l.id}
                className="cursor-pointer"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("a,button")) return;
                  router.push(href);
                }}
              >
                <TableCell className="max-w-64 py-2.5 pl-4">
                  <div className="flex items-center gap-1.5">
                    <Link href={href} className="truncate font-medium hover:text-primary hover:underline">
                      {l.name}
                    </Link>
                    {l.enquiry_count > 1 && (
                      <span title={`${l.enquiry_count} enquiries`} className="inline-flex shrink-0 items-center gap-0.5 text-[11px] font-medium text-warning">
                        <RepeatIcon className="size-3" />
                        {l.enquiry_count}
                      </span>
                    )}
                  </div>
                  <div className="truncate text-xs text-muted-foreground tabular-nums">
                    {[l.phone ?? l.email, service].filter(Boolean).join(" · ") || "No contact info"}
                  </div>
                </TableCell>
                <TableCell>
                  <StageBadge stage={lookups.stages.find((s) => s.id === l.stage_id)} />
                </TableCell>
                <TableCell className="max-w-36">{source ? <TintChip id={source.id}>{source.name}</TintChip> : <Dash />}</TableCell>
                <TableCell className="hidden max-w-40 truncate text-muted-foreground xl:table-cell">{branch ?? <Dash />}</TableCell>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <MemberAvatar member={member} className="ring-0" />
                    <span className={member ? "truncate" : "text-muted-foreground"}>{member?.name ?? "Unassigned"}</span>
                  </span>
                </TableCell>
                <TableCell>
                  <FollowUpChip lead={l} state={activityState(l, nowIso, todayEndIso)} tz={tz} />
                </TableCell>
                <TableCell className="pr-4 text-right text-muted-foreground tabular-nums">{fmt.date(l.created_at, tz)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div className="flex items-center justify-between gap-3 border-t px-4 py-2.5 text-sm text-muted-foreground">
        <span className="tabular-nums">
          {first.toLocaleString("en-IN")}–{last.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}
        </span>
        {pages > 1 && (
          <div className="flex items-center gap-2">
            <PageLink href={page > 1 ? prevHref : null} label="Previous page">
              <ChevronLeftIcon />
            </PageLink>
            <span className="tabular-nums">
              {page} / {pages}
            </span>
            <PageLink href={page < pages ? nextHref : null} label="Next page">
              <ChevronRightIcon />
            </PageLink>
          </div>
        )}
      </div>
    </div>
  );
}

function Dash() {
  return <span className="text-muted-foreground">—</span>;
}

function PageLink({ href, label, children }: { href: string | null; label: string; children: React.ReactNode }) {
  if (!href)
    return (
      <Button variant="outline" size="icon-sm" aria-label={label} disabled>
        {children}
      </Button>
    );
  return (
    <Button variant="outline" size="icon-sm" aria-label={label} asChild>
      <Link href={href} scroll={false}>
        {children}
      </Link>
    </Button>
  );
}
