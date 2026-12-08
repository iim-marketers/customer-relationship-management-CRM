import { io } from "next/cache";
import { dbError } from "@/lib/errors";
import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DayStrip } from "@/components/crm/day-strip";
import { AppointmentDialog } from "@/components/crm/dialogs/appointment-dialog";
import {
  ActiveFilters,
  FilterBar,
  type FilterDef,
} from "@/components/crm/filter-bar";
import { NavTransitionProvider } from "@/components/crm/nav-transition";
import { PageHeader } from "@/components/crm/page-header";
import { RefreshButton } from "@/components/crm/refresh-button";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  addDaysYmd,
  dayBounds,
  fmt,
  isYmd,
  toZonedInput,
  weekStart,
  ymdInTz,
} from "@/lib/dates";
import { clientLookups, getLookups, getProjectContext } from "@/lib/project";
import {
  MIN_SEARCH_LENGTH,
  cleanSearchTerm,
  contactSearchFilter,
} from "@/lib/search";
import { APPOINTMENT_STATUSES, type Appointment } from "@/lib/types";
import {
  type AppointmentRow,
  AppointmentsSkeleton,
  AppointmentsTable,
} from "./appointments-table";

export const metadata: Metadata = { title: "Appointments" };

type SP = {
  q?: string;
  date?: string;
  branch?: string;
  status?: string;
  assigned?: string;
};
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<SP> };

export default function AppointmentsPage(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 pt-3">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-16 rounded-lg" />
          <AppointmentsSkeleton />
        </div>
      }
    >
      <Appointments {...props} />
    </Suspense>
  );
}

async function Appointments({ params, searchParams }: Props) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getProjectContext(slug);
  const { supabase, project, tz, base } = ctx;
  const lookupsPromise = getLookups(slug);

  await io();
  const now = new Date();
  const today = ymdInTz(now, tz);
  const selected = isYmd(sp.date) ? sp.date : today;
  const day = dayBounds(selected, tz);
  const monday = weekStart(selected);
  const week = {
    from: dayBounds(monday, tz).from,
    to: dayBounds(addDaysYmd(monday, 6), tz).to,
  };

  let q = supabase
    .from("appointments")
    .select("*, lead:leads(id, name, phone), contact:contacts(id, name, phone)")
    .eq("project_id", project.id)
    .gte("scheduled_at", day.from.toISOString())
    .lt("scheduled_at", day.to.toISOString());
  let wq = supabase
    .from("appointments")
    .select("scheduled_at")
    .eq("project_id", project.id)
    .neq("status", "cancelled")
    .gte("scheduled_at", week.from.toISOString())
    .lt("scheduled_at", week.to.toISOString());
  if (sp.branch) {
    q = q.eq("branch_id", sp.branch);
    wq = wq.eq("branch_id", sp.branch);
  }
  if (sp.assigned) {
    q = q.eq("assigned_to", sp.assigned);
    wq = wq.eq("assigned_to", sp.assigned);
  }
  const term = cleanSearchTerm(sp.q);
  const searching = term.length >= MIN_SEARCH_LENGTH;
  if (searching) {
    const filter = contactSearchFilter(term);
    const [{ data: leadHits }, { data: contactHits }] = await Promise.all([
      supabase
        .from("leads")
        .select("id")
        .eq("project_id", project.id)
        .or(filter)
        .limit(200),
      supabase
        .from("contacts")
        .select("id")
        .eq("project_id", project.id)
        .or(filter)
        .limit(200),
    ]);
    const leadIds = (leadHits ?? []).map((r) => r.id);
    const contactIds = (contactHits ?? []).map((r) => r.id);
    const match = [
      leadIds.length ? `lead_id.in.(${leadIds.join(",")})` : null,
      contactIds.length ? `contact_id.in.(${contactIds.join(",")})` : null,
    ]
      .filter(Boolean)
      .join(",");
    if (match) {
      q = q.or(match);
      wq = wq.or(match);
    } else {
      q = q.eq("id", "00000000-0000-0000-0000-000000000000");
      wq = wq.eq("id", "00000000-0000-0000-0000-000000000000");
    }
  }
  if (sp.status && APPOINTMENT_STATUSES.some((s) => s.value === sp.status))
    q = q.eq("status", sp.status);

  const [lookups, { data, error }, { data: weekRows }] = await Promise.all([
    lookupsPromise,
    q.order("scheduled_at"),
    wq,
  ]);
  const cl = clientLookups(lookups);
  const rows = (data ?? []) as unknown as Appointment[];
  const marked = [
    ...new Set(
      (weekRows ?? []).map((r) => ymdInTz(new Date(r.scheduled_at), tz)),
    ),
  ];
  const dayLabel = selected === today ? "Today" : fmt.longDay(selected);
  const find = (list: { id: string; name: string }[], id: string | null) =>
    list.find((x) => x.id === id)?.name ?? null;
  const tableRows: AppointmentRow[] = rows.map((a) => {
    const who = a.contact ?? a.lead;
    return {
      id: a.id,
      scheduledAt: a.scheduled_at,
      time: fmt.time(a.scheduled_at, tz),
      duration: a.duration_minutes,
      name: who?.name ?? null,
      href: a.contact
        ? `${base}/customers/${a.contact.id}`
        : a.lead
          ? `${base}/leads/${a.lead.id}`
          : null,
      phone: who?.phone ?? null,
      service: find(lookups.services, a.service_id),
      branch: find(lookups.branches, a.branch_id),
      assignee: a.assigned_to
        ? lookups.memberName(a.assigned_to) || null
        : null,
      status: a.status,
    };
  });
  const defaultWhen = `${selected}T${selected === today ? toZonedInput(new Date(now.getTime() + 3600_000), tz).slice(11, 13) : "10"}:00`;

  const filterDefs: FilterDef[] = [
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
    {
      key: "status",
      label: "Status",
      allLabel: "All statuses",
      options: APPOINTMENT_STATUSES,
    },
    {
      key: "assigned",
      label: "With",
      allLabel: "Everyone",
      options: cl.members.map((m) => ({ value: m.id, label: m.name })),
    },
  ];

  return (
    <NavTransitionProvider>
      <PageHeader
        title="Appointments"
        description={`${rows.length} appointment${rows.length === 1 ? "" : "s"}`}
        actions={
          <>
            <RefreshButton />
            <AppointmentDialog
              slug={slug}
              projectId={project.id}
              contactLabel={project.contact_label}
              lookups={cl}
              defaultWhen={defaultWhen}
              trigger={
                <Button>
                  <PlusIcon /> Book
                </Button>
              }
            />
          </>
        }
        search={
          <FilterBar
            keep={["date", "q"]}
            filters={filterDefs}
            live
            placeholder="Search name, phone or email…"
          />
        }
      />
      <ActiveFilters
        filters={filterDefs}
        keep={["date", "q"]}
        className="mb-3 flex-wrap"
      />
      <DayStrip selected={selected} today={today} marked={marked} />
      <AppointmentsTable
        key={[selected, sp.q, sp.branch, sp.status, sp.assigned].join("|")}
        slug={slug}
        tz={tz}
        canDelete={ctx.canDelete}
        dayLabel={dayLabel}
        rows={tableRows}
        error={error ? dbError(error) : null}
        showBranch={lookups.multiBranch}
      />
    </NavTransitionProvider>
  );
}
