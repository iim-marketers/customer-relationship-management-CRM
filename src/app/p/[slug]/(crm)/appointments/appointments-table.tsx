"use client";

import { CalendarXIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AppointmentStatusMenu } from "@/components/crm/appointment-status-menu";
import { useNavTransition } from "@/components/crm/nav-transition";
import { NoResults } from "@/components/crm/no-results";
import { EmptyState } from "@/components/crm/panel";
import { TablePagination } from "@/components/crm/table-pagination";
import { useFitCount } from "@/components/crm/use-fit-count";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES } from "@/lib/pagination";
import type { AppointmentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AppointmentRowActions } from "./row-actions";

export type AppointmentRow = {
  id: string;
  scheduledAt: string;
  time: string;
  duration: number;
  name: string | null;
  href: string | null;
  phone: string | null;
  service: string | null;
  branch: string | null;
  assignee: string | null;
  status: AppointmentStatus;
};

export function AppointmentsTable({
  slug,
  tz,
  canDelete,
  dayLabel,
  rows,
  error,
  showBranch,
}: {
  slug: string;
  tz: string;
  canDelete: boolean;
  dayLabel: string;
  rows: AppointmentRow[];
  error: string | null;
  showBranch: boolean;
}) {
  const [pending] = useNavTransition();
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(DEFAULT_PAGE_SIZE);
  if (pending) return <AppointmentsSkeleton showBranch={showBranch} />;

  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * size, current * size);
  const when = dayLabel === "Today" ? "today" : `on ${dayLabel}`;

  return (
    <section>
      <SectionTitle title={dayLabel} />
      {error ? (
        <EmptyState className="rounded-lg border bg-card py-12">
          Couldn&apos;t load appointments. {error}
        </EmptyState>
      ) : rows.length === 0 ? (
        <NoResults
          noun="appointments"
          filterKeys={["branch", "status", "assigned"]}
          keep={["date"]}
          hint={`Nothing ${when} matches. Try another day — days with matching appointments are marked on the strip above.`}
          empty={
            <EmptyState icon={CalendarXIcon} title={`No appointments ${when}`}>
              Book one, or pick another day from the strip above.
            </EmptyState>
          }
        />
      ) : (
        <TableCard
          footer={
            rows.length > PAGE_SIZES[0] && (
              <TablePagination
                page={current}
                size={size}
                total={rows.length}
                noun="appointments"
                onPageChange={setPage}
                onSizeChange={(s) => {
                  setSize(s);
                  setPage(1);
                }}
              />
            )
          }
        >
          <AppointmentsHeader showBranch={showBranch} />
          <TableBody>
            {visible.map((a) => (
              <AppointmentTableRow
                key={a.id}
                row={a}
                slug={slug}
                tz={tz}
                canDelete={canDelete}
                showBranch={showBranch}
              />
            ))}
          </TableBody>
        </TableCard>
      )}
    </section>
  );
}

function AppointmentTableRow({
  row: a,
  slug,
  tz,
  canDelete,
  showBranch,
}: {
  row: AppointmentRow;
  slug: string;
  tz: string;
  canDelete: boolean;
  showBranch: boolean;
}) {
  const router = useRouter();
  return (
    <TableRow
      className={cn(a.href && "cursor-pointer")}
      onClick={(e) => {
        if (
          !a.href ||
          !e.currentTarget.contains(e.target as Node) ||
          (e.target as HTMLElement).closest(
            "a,button,[role=menuitem],[role=menuitemradio]",
          )
        )
          return;
        router.push(a.href);
      }}
    >
      <TableCell className="py-2.5 pl-4">
        <div className="font-semibold whitespace-nowrap tabular-nums">
          {a.time}
        </div>
        <div className="text-xs text-muted-foreground">{a.duration} min</div>
      </TableCell>
      <TableCell>
        {a.href ? (
          <Link
            href={a.href}
            className="block truncate font-medium hover:text-primary hover:underline"
          >
            {a.name}
          </Link>
        ) : (
          <span className="block truncate font-medium text-muted-foreground">
            Deleted record
          </span>
        )}
      </TableCell>
      <TableCell className="truncate text-muted-foreground tabular-nums">
        {a.phone ? (
          <a href={`tel:${a.phone}`} className="hover:text-foreground hover:underline">
            {a.phone}
          </a>
        ) : (
          <Dash />
        )}
      </TableCell>
      <TableCell className="truncate">{a.service ?? <Dash />}</TableCell>
      {showBranch && (
        <TableCell className="hidden truncate text-muted-foreground lg:table-cell">
          {a.branch ?? <Dash />}
        </TableCell>
      )}
      <TableCell className="truncate">
        {a.assignee ?? (
          <span className="text-xs text-muted-foreground">Unassigned</span>
        )}
      </TableCell>
      <TableCell>
        <AppointmentStatusMenu slug={slug} id={a.id} status={a.status} />
      </TableCell>
      <TableCell className="pr-3 text-right">
        <AppointmentRowActions
          slug={slug}
          id={a.id}
          tz={tz}
          scheduledAt={a.scheduledAt}
          canDelete={canDelete}
        />
      </TableCell>
    </TableRow>
  );
}

function SectionTitle({ title, count }: { title: string; count?: number }) {
  return (
    <h2 className="mb-2 flex items-center gap-2 text-xs font-bold tracking-widest text-muted-foreground uppercase">
      {title}
      {count !== undefined && (
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] tabular-nums">
          {count}
        </span>
      )}
    </h2>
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
      <Table className="min-w-2xl table-fixed">{children}</Table>
      {footer}
    </div>
  );
}

function AppointmentsHeader({ showBranch }: { showBranch: boolean }) {
  return (
    <TableHeader>
      <TableRow className="bg-muted/50 text-xs hover:bg-muted/50 [&>th]:h-9 [&>th]:font-medium [&>th]:text-muted-foreground">
        <TableHead className="w-28 pl-4">Time</TableHead>
        <TableHead>Client</TableHead>
        <TableHead>Phone</TableHead>
        <TableHead>Service</TableHead>
        {showBranch && (
          <TableHead className="hidden lg:table-cell">Branch</TableHead>
        )}
        <TableHead>With</TableHead>
        <TableHead className="w-36">Status</TableHead>
        <TableHead className="w-14 pr-3">
          <span className="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  );
}

const NAME_WIDTHS = ["w-28", "w-36", "w-24", "w-32", "w-20", "w-28"];

export function AppointmentsSkeleton({
  showBranch = true,
}: {
  showBranch?: boolean;
}) {
  const [ref, count] = useFitCount<HTMLTableRowElement>();
  return (
    <section aria-busy="true" aria-label="Loading appointments">
      <Skeleton className="mb-2 h-4 w-24" />
      <TableCard>
        <AppointmentsHeader showBranch={showBranch} />
        <TableBody>
          {Array.from({ length: count }, (_, i) => (
            <TableRow
              key={i}
              ref={i === 0 ? ref : undefined}
              aria-hidden
              className="hover:bg-transparent"
            >
              <TableCell className="py-2.5 pl-4">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="mt-1.5 h-3 w-10" />
              </TableCell>
              <TableCell>
                <Skeleton
                  className={`h-3.5 ${NAME_WIDTHS[i % NAME_WIDTHS.length]}`}
                />
              </TableCell>
              <TableCell>
                <Skeleton className="h-3.5 w-24" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-3.5 w-24" />
              </TableCell>
              {showBranch && (
                <TableCell className="hidden lg:table-cell">
                  <Skeleton className="h-3.5 w-20" />
                </TableCell>
              )}
              <TableCell>
                <Skeleton className="h-3.5 w-20" />
              </TableCell>
              <TableCell>
                <Skeleton className="h-5 w-20 rounded-md" />
              </TableCell>
              <TableCell className="pr-3">
                <Skeleton className="ml-auto size-8 rounded-md" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableCard>
    </section>
  );
}

function Dash() {
  return <span className="text-muted-foreground">—</span>;
}
