import {
  ArrowRightIcon,
  ChevronRightIcon,
  ClockIcon,
  MailIcon,
  PhoneIcon,
  PhoneIncomingIcon,
  PhoneMissedIcon,
  PhoneOutgoingIcon,
  RotateCwIcon,
  SearchXIcon,
  TriangleAlertIcon,
  UserRoundCheckIcon,
  UserRoundIcon,
  UsersRoundIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CallBadge, StageBadge } from "@/components/crm/badges";
import { NavTransitionProvider } from "@/components/crm/nav-transition";
import { NoResults } from "@/components/crm/no-results";
import { PageHeader } from "@/components/crm/page-header";
import { EmptyState, Panel } from "@/components/crm/panel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt, formatDuration } from "@/lib/dates";
import { dbError } from "@/lib/errors";
import { getLookups, getProjectContext, type Lookups } from "@/lib/project";
import { MIN_SEARCH_LENGTH, callSearchFilter, cleanSearchTerm, contactSearchFilter } from "@/lib/search";
import type { CallDirection, CallStatus } from "@/lib/types";
import { cn, initials } from "@/lib/utils";
import { ResultTabs, ResultsBody, SearchBox } from "./search-ui";

export const metadata: Metadata = { title: "Search" };

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; type?: string }> };

const TYPES = ["leads", "contacts", "calls"] as const;
type ResultType = (typeof TYPES)[number];

const PREVIEW = 5;
const FULL = 50;
const ID_LIMIT = 200;

type LeadHit = { id: string; name: string; phone: string | null; email: string | null; stage_id: string; contact_id: string | null; created_at: string };
type ContactHit = { id: string; name: string; phone: string | null; email: string | null; created_at: string };
type CallHit = {
  id: string;
  contact_name: string | null;
  phone: string;
  direction: CallDirection;
  status: CallStatus;
  duration_seconds: number;
  called_at: string;
};

const LEAD_COLS = "id, name, phone, email, stage_id, contact_id, created_at";
const CONTACT_COLS = "id, name, phone, email, created_at";
const CALL_COLS = "id, contact_name, phone, direction, status, duration_seconds, called_at";

export default function SearchPage(props: Props) {
  return (
    <Suspense fallback={<SearchSkeleton />}>
      <Search {...props} />
    </Suspense>
  );
}

function SearchSkeleton() {
  return (
    <div className="pt-3">
      <Skeleton className="mb-4 h-10 w-48" />
      <div className="mx-auto max-w-4xl space-y-5">
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-8 w-80" />
        <Skeleton className="h-72 rounded-lg" />
      </div>
    </div>
  );
}

async function Search({ params, searchParams }: Props) {
  const { slug } = await params;
  const { q, type } = await searchParams;
  const ctx = await getProjectContext(slug);
  const lookupsPromise = getLookups(slug);
  const term = cleanSearchTerm(q);
  const label = ctx.project.contact_label;
  const placeholder = `Search leads, ${label.toLowerCase()} and calls by name, phone or email…`;

  return (
    <NavTransitionProvider>
      <PageHeader title="Search" description={`Find anyone across leads, ${label.toLowerCase()} and call logs`} />
      <div className="mx-auto max-w-4xl space-y-5 pb-10">
        <SearchBox placeholder={placeholder} />
        {term.length >= MIN_SEARCH_LENGTH ? (
          <Results ctx={ctx} lookupsPromise={lookupsPromise} term={term} type={TYPES.find((t) => t === type)} />
        ) : (
          <Landing ctx={ctx} lookupsPromise={lookupsPromise} />
        )}
      </div>
    </NavTransitionProvider>
  );
}

type Ctx = Awaited<ReturnType<typeof getProjectContext>>;

async function Results({
  ctx,
  lookupsPromise,
  term,
  type,
}: {
  ctx: Ctx;
  lookupsPromise: Promise<Lookups>;
  term: string;
  type: ResultType | undefined;
}) {
  const { supabase, project, base, tz } = ctx;
  const filter = contactSearchFilter(term);
  const [leads, contacts] = await Promise.all([
    supabase.from("leads").select(LEAD_COLS, { count: "exact" }).eq("project_id", project.id).or(filter).order("created_at", { ascending: false }).limit(ID_LIMIT),
    supabase.from("contacts").select(CONTACT_COLS, { count: "exact" }).eq("project_id", project.id).or(filter).order("created_at", { ascending: false }).limit(ID_LIMIT),
  ]);
  const leadRows = (leads.data ?? []) as LeadHit[];
  const contactRows = (contacts.data ?? []) as ContactHit[];
  const [calls, lookups] = await Promise.all([
    supabase
      .from("call_logs")
      .select(CALL_COLS, { count: "exact" })
      .eq("project_id", project.id)
      .or(callSearchFilter(term, leadRows.map((r) => r.id), contactRows.map((r) => r.id)))
      .order("called_at", { ascending: false })
      .limit(FULL),
    lookupsPromise,
  ]);
  const callRows = (calls.data ?? []) as CallHit[];

  const error = leads.error ?? contacts.error ?? calls.error;
  if (error) {
    return (
      <EmptyState
        icon={TriangleAlertIcon}
        tone="destructive"
        title="Search failed"
        action={
          <Button variant="outline" asChild>
            <Link href={`${base}/search?q=${encodeURIComponent(term)}`}>
              <RotateCwIcon /> Try again
            </Link>
          </Button>
        }
      >
        {dbError(error)}
      </EmptyState>
    );
  }

  const counts = { leads: leads.count ?? leadRows.length, contacts: contacts.count ?? contactRows.length, calls: calls.count ?? callRows.length };
  const total = counts.leads + counts.contacts + counts.calls;
  const qs = (t?: ResultType) => `${base}/search?q=${encodeURIComponent(term)}${t ? `&type=${t}` : ""}`;
  const moduleHref = { leads: `${base}/leads`, contacts: `${base}/customers`, calls: `${base}/call-logs` };
  const names = { leads: "Leads", contacts: project.contact_label, calls: "Calls" };
  const icons = { leads: UserRoundIcon, contacts: UsersRoundIcon, calls: PhoneIcon };

  const tabs = [
    { value: "all", label: "All", count: total },
    ...TYPES.map((t) => ({ value: t, label: names[t], count: counts[t] })),
  ];

  const list = (t: ResultType, limit: number) => {
    if (t === "leads")
      return leadRows.slice(0, limit).map((l) => <LeadRow key={l.id} lead={l} lookups={lookups} term={term} base={base} tz={tz} />);
    if (t === "contacts") return contactRows.slice(0, limit).map((c) => <ContactRow key={c.id} contact={c} term={term} base={base} tz={tz} />);
    return callRows.slice(0, limit).map((c) => <CallRow key={c.id} call={c} term={term} base={base} tz={tz} />);
  };

  const summary = (
    <p className="text-sm text-muted-foreground">
      {total === 0 ? "No matches" : `${total.toLocaleString("en-IN")} ${total === 1 ? "match" : "matches"}`} for{" "}
      <span className="font-medium break-all text-foreground">“{term}”</span>
    </p>
  );

  let body: React.ReactNode;
  if (total === 0) {
    body = (
      <NoResults
        noun="results"
        filterKeys={[]}
        hint={`Nothing in leads, ${project.contact_label.toLowerCase()} or call logs matches. Check the spelling, or try part of a name, the last few digits of a phone number, or an email.`}
      />
    );
  } else if (!type) {
    body = (
      <div className="space-y-4">
        {TYPES.filter((t) => counts[t] > 0).map((t) => (
          <Panel
            key={t}
            icon={icons[t]}
            title={
              <>
                {names[t]}
                <CountPill n={counts[t]} />
              </>
            }
            action={
              counts[t] > PREVIEW ? (
                <Link href={qs(t)} scroll={false} className="flex items-center gap-1 text-sm font-medium text-info hover:underline">
                  View all {counts[t].toLocaleString("en-IN")} <ArrowRightIcon className="size-3.5" />
                </Link>
              ) : null
            }
            bodyClassName="p-0"
          >
            <ul className="divide-y">{list(t, PREVIEW)}</ul>
          </Panel>
        ))}
      </div>
    );
  } else if (counts[type] === 0) {
    body = (
      <EmptyState
        icon={SearchXIcon}
        title={
          <>
            No {names[type].toLowerCase()} match <span className="break-all">“{term}”</span>
          </>
        }
        action={
          <Button variant="outline" asChild>
            <Link href={qs()} scroll={false}>
              See all {total.toLocaleString("en-IN")} {total === 1 ? "match" : "matches"}
            </Link>
          </Button>
        }
      >
        There are matches in other sections.
      </EmptyState>
    );
  } else {
    const shown = Math.min(counts[type], FULL);
    body = (
      <Panel bodyClassName="p-0">
        <ul className="divide-y">{list(type, FULL)}</ul>
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
          <span>
            Showing {shown.toLocaleString("en-IN")} of {counts[type].toLocaleString("en-IN")}
          </span>
          <Link href={`${moduleHref[type]}?q=${encodeURIComponent(term)}`} className="flex items-center gap-1 font-medium text-info hover:underline">
            Open in {names[type]} to filter and sort <ArrowRightIcon className="size-3" />
          </Link>
        </footer>
      </Panel>
    );
  }

  return (
    <>
      <div className="space-y-3">
        <ResultTabs tabs={tabs} />
        {summary}
      </div>
      <ResultsBody>{body}</ResultsBody>
    </>
  );
}

async function Landing({ ctx, lookupsPromise }: { ctx: Ctx; lookupsPromise: Promise<Lookups> }) {
  const { supabase, project, base, tz } = ctx;
  const [leads, contacts, lookups] = await Promise.all([
    supabase.from("leads").select(LEAD_COLS).eq("project_id", project.id).order("created_at", { ascending: false }).limit(PREVIEW),
    supabase.from("contacts").select(CONTACT_COLS).eq("project_id", project.id).order("created_at", { ascending: false }).limit(PREVIEW),
    lookupsPromise,
  ]);
  const leadRows = (leads.data ?? []) as LeadHit[];
  const contactRows = (contacts.data ?? []) as ContactHit[];
  const tips = [
    { icon: UserRoundIcon, label: "Name", example: "Full or partial, e.g. “Priya”" },
    { icon: PhoneIcon, label: "Phone", example: "Any part, with or without +91" },
    { icon: MailIcon, label: "Email", example: "Full address or just the domain" },
  ];

  return (
    <ResultsBody>
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          {tips.map((t) => (
            <div key={t.label} className="flex items-start gap-3 rounded-lg border border-dashed bg-muted/30 px-4 py-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <t.icon className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium">{t.label}</div>
                <div className="text-xs text-muted-foreground">{t.example}</div>
              </div>
            </div>
          ))}
        </div>
        {(leadRows.length > 0 || contactRows.length > 0) && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel
              icon={ClockIcon}
              title="Recent leads"
              action={<ViewAll href={`${base}/leads`} />}
              bodyClassName="p-0"
            >
              {leadRows.length ? (
                <ul className="divide-y">
                  {leadRows.map((l) => (
                    <LeadRow key={l.id} lead={l} lookups={lookups} base={base} tz={tz} compact />
                  ))}
                </ul>
              ) : (
                <EmptyState className="m-4">No leads yet.</EmptyState>
              )}
            </Panel>
            <Panel
              icon={ClockIcon}
              title={`Recent ${project.contact_label.toLowerCase()}`}
              action={<ViewAll href={`${base}/customers`} />}
              bodyClassName="p-0"
            >
              {contactRows.length ? (
                <ul className="divide-y">
                  {contactRows.map((c) => (
                    <ContactRow key={c.id} contact={c} base={base} tz={tz} compact />
                  ))}
                </ul>
              ) : (
                <EmptyState className="m-4">No {project.contact_label.toLowerCase()} yet.</EmptyState>
              )}
            </Panel>
          </div>
        )}
      </div>
    </ResultsBody>
  );
}

function ViewAll({ href }: { href: string }) {
  return (
    <Link href={href} className="flex items-center gap-1 text-sm font-medium text-info hover:underline">
      View all <ArrowRightIcon className="size-3.5" />
    </Link>
  );
}

function CountPill({ n }: { n: number }) {
  return <span className="rounded-full bg-muted px-2 py-px text-xs font-semibold text-muted-foreground tabular-nums">{n.toLocaleString("en-IN")}</span>;
}

function Highlight({ text, term }: { text: string; term?: string }) {
  const needle = term?.trim().toLowerCase();
  if (!needle) return text;
  const hay = text.toLowerCase();
  const parts: React.ReactNode[] = [];
  let from = 0;
  for (let at = hay.indexOf(needle); at !== -1; at = hay.indexOf(needle, from)) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(
      <mark key={at} className="rounded-sm bg-warning/25 px-px text-inherit">
        {text.slice(at, at + needle.length)}
      </mark>,
    );
    from = at + needle.length;
  }
  if (parts.length === 0) return text;
  if (from < text.length) parts.push(text.slice(from));
  return <>{parts}</>;
}

function Meta({ items }: { items: React.ReactNode[] }) {
  const shown = items.filter(Boolean);
  return (
    <div className="flex min-w-0 items-center gap-1.5 truncate text-xs text-muted-foreground">
      {shown.map((item, i) => (
        <span key={i} className="flex min-w-0 items-center gap-1.5">
          {i > 0 && <span aria-hidden className="text-muted-foreground/50">·</span>}
          <span className="truncate">{item}</span>
        </span>
      ))}
    </div>
  );
}

function Row({
  href,
  avatar,
  title,
  badges,
  meta,
  aside,
}: {
  href: string;
  avatar: React.ReactNode;
  title: React.ReactNode;
  badges?: React.ReactNode;
  meta: React.ReactNode;
  aside?: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-center gap-3 px-4 py-3 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-info/40 focus-visible:ring-inset"
      >
        {avatar}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-medium group-hover:text-primary">{title}</span>
            {badges}
          </div>
          {meta}
        </div>
        {aside && <div className="flex shrink-0 items-center gap-3 text-right">{aside}</div>}
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-muted-foreground" />
      </Link>
    </li>
  );
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold", className)}>
      {initials(name)}
    </span>
  );
}

function When({ label, iso, tz, className }: { label: string; iso: string; tz: string; className?: string }) {
  return (
    <span className={cn("hidden w-24 text-xs text-muted-foreground sm:block", className)}>
      <span className="block text-[10px] tracking-wide uppercase opacity-70">{label}</span>
      {fmt.date(iso, tz)}
    </span>
  );
}

function LeadRow({
  lead,
  lookups,
  term,
  base,
  tz,
  compact,
}: {
  lead: LeadHit;
  lookups: Lookups;
  term?: string;
  base: string;
  tz: string;
  compact?: boolean;
}) {
  return (
    <Row
      href={`${base}/leads/${lead.id}`}
      avatar={<Avatar name={lead.name} className="bg-primary/10 text-primary" />}
      title={<Highlight text={lead.name} term={term} />}
      badges={
        lead.contact_id ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-info/10 px-1.5 py-px text-[11px] font-medium text-info">
            <UserRoundCheckIcon className="size-3" /> Converted
          </span>
        ) : null
      }
      meta={
        <Meta
          items={[
            lead.phone && <Highlight key="p" text={lead.phone} term={term} />,
            lead.email && <Highlight key="e" text={lead.email} term={term} />,
            !lead.phone && !lead.email && "No contact details",
          ]}
        />
      }
      aside={
        <>
          <StageBadge stage={lookups.stages.find((s) => s.id === lead.stage_id)} />
          {!compact && <When label="Added" iso={lead.created_at} tz={tz} />}
        </>
      }
    />
  );
}

function ContactRow({ contact, term, base, tz, compact }: { contact: ContactHit; term?: string; base: string; tz: string; compact?: boolean }) {
  return (
    <Row
      href={`${base}/customers/${contact.id}`}
      avatar={<Avatar name={contact.name} className="bg-success/10 text-success" />}
      title={<Highlight text={contact.name} term={term} />}
      meta={
        <Meta
          items={[
            contact.phone && <Highlight key="p" text={contact.phone} term={term} />,
            contact.email && <Highlight key="e" text={contact.email} term={term} />,
            !contact.phone && !contact.email && "No contact details",
          ]}
        />
      }
      aside={compact ? <span className="text-xs text-muted-foreground">{fmt.date(contact.created_at, tz)}</span> : <When label="Since" iso={contact.created_at} tz={tz} />}
    />
  );
}

function CallRow({ call, term, base, tz }: { call: CallHit; term?: string; base: string; tz: string }) {
  const missed = call.status === "missed";
  const Icon = missed ? PhoneMissedIcon : call.direction === "incoming" ? PhoneIncomingIcon : PhoneOutgoingIcon;
  return (
    <Row
      href={`${base}/call-logs/${call.id}`}
      avatar={
        <span
          aria-hidden
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full",
            missed ? "bg-destructive/10 text-destructive" : call.direction === "incoming" ? "bg-info/10 text-info" : "bg-warning/12 text-warning",
          )}
        >
          <Icon className="size-4" />
        </span>
      }
      title={<Highlight text={call.contact_name || call.phone} term={term} />}
      meta={
        <Meta
          items={[
            call.contact_name && <Highlight key="p" text={call.phone} term={term} />,
            <span key="d" className="capitalize">
              {call.direction}
            </span>,
            call.duration_seconds > 0 && <span key="t" className="tabular-nums">{formatDuration(call.duration_seconds)}</span>,
            <span key="w" className="sm:hidden">
              {fmt.dateTime(call.called_at, tz)}
            </span>,
          ]}
        />
      }
      aside={
        <>
          <CallBadge status={call.status} />
          <span className="hidden w-36 text-xs text-muted-foreground sm:block">{fmt.dateTime(call.called_at, tz)}</span>
        </>
      }
    />
  );
}
