import { io } from "next/cache";
import { dbError } from "@/lib/errors";
import { pageWindow } from "@/lib/pagination";
import { parseSort } from "@/lib/sorting";
import { PlusIcon, UsersIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActiveFilters, FilterBar } from "@/components/crm/filter-bar";
import { NavTransitionProvider } from "@/components/crm/nav-transition";
import { PageHeader } from "@/components/crm/page-header";
import { RefreshButton } from "@/components/crm/refresh-button";
import { TablePagination } from "@/components/crm/table-pagination";
import { SortableHead } from "@/components/crm/sortable-head";
import { NoResults } from "@/components/crm/no-results";
import { EmptyState } from "@/components/crm/panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fmt, RANGE_OPTIONS, resolveRange } from "@/lib/dates";
import { clientLookups, getLookups, getProjectContext } from "@/lib/project";
import {
  cleanSearchTerm,
  contactSearchFilter,
  MIN_SEARCH_LENGTH,
} from "@/lib/search";
import type { Contact } from "@/lib/types";
import { ContactFormDialog } from "./contact-form-dialog";
import {
  ContactsBody,
  ContactsRows,
  ContactsTableSkeleton,
  HideWhileLoading,
} from "./contacts-loading";
import { singularOf } from "./labels";

export const metadata: Metadata = { title: "Records" };

type Params = Promise<{ slug: string }>;
const CONTACT_SORTS = ["name", "phone", "created"] as const;

type Search = Promise<Record<string, string | undefined>>;

export default function ContactsPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 pt-3">
          <Skeleton className="h-10 w-64" />
          <ContactsTableSkeleton />
        </div>
      }
    >
      <Contacts params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Contacts({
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
  const range = resolveRange(sp.range, ctx.tz, new Date());
  const { page, size, from, to } = pageWindow(sp);
  const sort = parseSort(sp, CONTACT_SORTS, { key: "created", dir: "desc" });
  const sortColumn = { name: "name", phone: "phone", created: "created_at" }[
    sort.key
  ];
  const label = ctx.project.contact_label;
  const singular = singularOf(label);

  let query = ctx.supabase
    .from("contacts")
    .select(
      "id, name, phone, email, branch_id, service_id, source_id, assigned_to, notes, created_at, appointments(count)",
      {
        count: "exact",
      },
    )
    .eq("project_id", ctx.project.id)
    .order(sortColumn, { ascending: sort.ascending, nullsFirst: false })
    .order("id")
    .range(from, to);
  const term = cleanSearchTerm(sp.q);
  if (term.length >= MIN_SEARCH_LENGTH) query = query.or(contactSearchFilter(term));
  if (sp.branch) query = query.eq("branch_id", sp.branch);
  if (sp.assigned) query = query.eq("assigned_to", sp.assigned);
  if (sp.service) query = query.eq("service_id", sp.service);
  if (range.from) query = query.gte("created_at", range.from.toISOString());
  if (range.to) query = query.lt("created_at", range.to.toISOString());

  const [lookups, { data, count, error }] = await Promise.all([lookupsPromise, query]);
  const rows = (data ?? []) as unknown as (Contact & {
    appointments: { count: number }[];
  })[];
  const total = count ?? 0;
  const base = `/p/${slug}`;
  const sortProps = {
    sort: { key: sort.key, dir: sort.dir },
    pathname: `${base}/customers`,
    searchParams: sp,
  };
  const nameOf = <T extends { id: string; name: string }>(
    list: T[],
    id: string | null,
  ) => list.find((x) => x.id === id)?.name;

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
            label: "Assigned to",
            allLabel: "Everyone",
            options: lookups.members.map((m) => ({
              value: m.user_id,
              label: m.profile?.full_name || m.profile?.email || "Unknown",
            })),
          },
        ]),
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
        title={`${singular} Records`}
        actions={
          <>
            <ContactFormDialog
              slug={slug}
              singular={singular}
              lookups={clientLookups(lookups)}
              trigger={
                <Button>
                  <PlusIcon /> Add {singular.toLowerCase()}
                </Button>
              }
            />
            <RefreshButton />
          </>
        }
        search={
          <FilterBar
            filters={filters}
            keep={["q"]}
            live
            placeholder="Search name, phone or email…"
          />
        }
      />
      <ActiveFilters
        filters={filters}
        keep={["q"]}
        className="-mt-1 mb-4 flex-wrap"
      />

      <ContactsBody empty={rows.length === 0} showBranch={lookups.multiBranch}>
        {error ? (
          <EmptyState>
            Couldn&apos;t load {label.toLowerCase()}. {dbError(error)}
          </EmptyState>
        ) : rows.length === 0 ? (
          <NoResults
            noun={label.toLowerCase()}
            filterKeys={["branch", "assigned", "service", "range"]}
            keep={["sort", "dir", "size"]}
            empty={
              <EmptyState icon={UsersIcon} title={`No ${label.toLowerCase()} yet`}>
                Converting a lead adds them here automatically.
              </EmptyState>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="text-[11px] tracking-wider uppercase">
                  <SortableHead
                    label={singular}
                    sortKey="name"
                    className="pl-4"
                    {...sortProps}
                  />
                  <SortableHead label="Phone" sortKey="phone" {...sortProps} />
                  {lookups.multiBranch && <TableHead>Branch</TableHead>}
                  <TableHead>Assigned to</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead className="text-right">Appointments</TableHead>
                  <SortableHead
                    label="Since"
                    sortKey="created"
                    firstDir="desc"
                    className="pr-4"
                    {...sortProps}
                  />
                </TableRow>
              </TableHeader>
              <TableBody>
                <ContactsRows showBranch={lookups.multiBranch}>
                  {rows.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="max-w-56 truncate pl-4 font-medium">
                        <Link
                          href={`${base}/customers/${c.id}`}
                          className="text-info hover:underline"
                        >
                          {c.name}
                        </Link>
                      </TableCell>
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        {c.phone ?? "—"}
                      </TableCell>
                      {lookups.multiBranch && (
                        <TableCell className="max-w-44 truncate">
                          {nameOf(lookups.branches, c.branch_id) ?? "—"}
                        </TableCell>
                      )}
                      <TableCell className="max-w-40 truncate">
                        {lookups.memberName(c.assigned_to)}
                      </TableCell>
                      <TableCell className="max-w-48 truncate">
                        {nameOf(lookups.services, c.service_id) ?? "Not set"}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {c.appointments?.[0]?.count ?? 0}
                      </TableCell>
                      <TableCell className="pr-4 whitespace-nowrap text-muted-foreground">
                        {fmt.date(c.created_at, ctx.tz)}
                      </TableCell>
                    </TableRow>
                  ))}
                </ContactsRows>
              </TableBody>
            </Table>
            {total > 10 && (
              <HideWhileLoading>
                <TablePagination
                  pathname={`${base}/customers`}
                  searchParams={sp}
                  page={page}
                  size={size}
                  total={total}
                  noun={label.toLowerCase()}
                />
              </HideWhileLoading>
            )}
          </div>
        )}
      </ContactsBody>
    </NavTransitionProvider>
  );
}
