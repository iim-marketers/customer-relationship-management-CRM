import { io } from "next/cache";
import {
  ExternalLinkIcon,
  FileAudioIcon,
  HistoryIcon,
  PhoneCallIcon,
  PhoneIcon,
  PhoneIncomingIcon,
  PhoneOutgoingIcon,
  PlusIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CallBadge } from "@/components/crm/badges";
import { EmptyState, Panel } from "@/components/crm/panel";
import { PageCrumb } from "@/components/crm/page-crumb";
import { PageHeader } from "@/components/crm/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { fmt, formatDuration, toZonedInput } from "@/lib/dates";
import { phoneKey } from "@/lib/lead-import";
import { clientLookups, getLookups, getProjectContext } from "@/lib/project";
import { recordingLinks } from "@/lib/recordings";
import type { CallLog } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CallLogDialog } from "../call-log-dialog";
import {
  CreateLeadFromCallButton,
  DeleteCallButton,
} from "./call-detail-actions";

export const metadata: Metadata = { title: "Call details" };

type Params = Promise<{ slug: string; id: string }>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CALL_COLUMNS =
  "id, lead_id, contact_id, contact_name, phone, phone_key, direction, status, agent_status, handled_by, branch_id, duration_seconds, recording_url, recording_path, remarks, called_at";

export default function CallDetailPage({ params }: { params: Params }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 pt-3">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-16 rounded-lg" />
          <div className="grid gap-4 lg:grid-cols-3">
            <Skeleton className="h-80 rounded-lg" />
            <Skeleton className="h-80 rounded-lg lg:col-span-2" />
          </div>
        </div>
      }
    >
      <CallDetail params={params} />
    </Suspense>
  );
}

async function CallDetail({ params }: { params: Params }) {
  const { slug, id } = await params;
  if (!UUID.test(id)) notFound();
  const ctx = await getProjectContext(slug);
  const base = `/p/${slug}`;

  const [lookups, { data: call }] = await Promise.all([
    getLookups(slug),
    ctx.supabase
      .from("call_logs")
      .select(CALL_COLUMNS)
      .eq("id", id)
      .eq("project_id", ctx.project.id)
      .maybeSingle<CallLog>(),
  ]);
  if (!call) notFound();

  const key = call.phone_key ?? phoneKey(call.phone);
  const historyFilter = [
    `id.eq.${call.id}`,
    key.length >= 7 && `phone_key.eq.${key}`,
    call.lead_id && `lead_id.eq.${call.lead_id}`,
    call.contact_id && `contact_id.eq.${call.contact_id}`,
  ]
    .filter(Boolean)
    .join(",");

  const [{ data: historyRows }, { data: lead }, { data: contact }, recordings] =
    await Promise.all([
      ctx.supabase
        .from("call_logs")
        .select(CALL_COLUMNS)
        .eq("project_id", ctx.project.id)
        .or(historyFilter)
        .order("called_at", { ascending: false })
        .limit(200),
      call.lead_id
        ? ctx.supabase
            .from("leads")
            .select("id, name")
            .eq("id", call.lead_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      call.contact_id
        ? ctx.supabase
            .from("contacts")
            .select("id, name")
            .eq("id", call.contact_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      recordingLinks(ctx.supabase, [call]),
    ]);
  const history = (historyRows ?? []) as CallLog[];
  await io();
  const now = new Date();

  const name = call.contact_name || lead?.name || contact?.name || call.phone;
  const position = history.length - history.findIndex((c) => c.id === call.id);
  const answered = history.filter((c) => c.status === "answered").length;
  const talkTime = history.reduce((sum, c) => sum + c.duration_seconds, 0);
  const latest = history[0] ?? call;
  const recording = recordings.get(call.id);
  const branchName =
    lookups.branches.find((b) => b.id === call.branch_id)?.name ?? "—";
  const singular = ctx.project.contact_label.replace(/s$/, "");
  const DirectionIcon =
    call.direction === "incoming" ? PhoneIncomingIcon : PhoneOutgoingIcon;
  const nextAfterDelete = history.find((c) => c.id !== call.id);

  const details: [string, React.ReactNode][] = [
    ["Called at", fmt.dateTime(call.called_at, ctx.tz)],
    [
      "Type",
      <span key="type" className="inline-flex items-center gap-1.5 capitalize">
        <DirectionIcon className="size-3.5 text-muted-foreground" />
        {call.direction}
      </span>,
    ],
    ["Duration", formatDuration(call.duration_seconds)],
    ["Handled by", call.handled_by ?? "—"],
    ["Agent status", call.agent_status ?? "—"],
    ...(lookups.multiBranch
      ? [["Branch", branchName] as [string, React.ReactNode]]
      : []),
  ];

  const stats: [string, React.ReactNode][] = [
    ["Total calls", history.length],
    ["Answered", answered],
    ["Not answered", history.length - answered],
    ["Talk time", formatDuration(talkTime)],
    ["Last call", fmt.dateTime(latest.called_at, ctx.tz)],
  ];

  return (
    <>
      <PageCrumb label={name} />
      <PageHeader
        title={name}
        description={
          <span className="flex flex-wrap items-center gap-x-3">
            <a
              href={`tel:${call.phone}`}
              className="inline-flex items-center gap-1 tabular-nums hover:text-foreground"
            >
              <PhoneIcon className="size-3" /> {call.phone}
            </a>
            {lead ? (
              <Link
                href={`${base}/leads/${lead.id}`}
                title={`Open lead · ${lead.name}`}
                className="rounded border border-info/30 bg-info/10 px-1 py-px text-[10px] leading-none font-medium text-info transition-colors hover:bg-info/20"
              >
                Lead
              </Link>
            ) : contact ? (
              <Link
                href={`${base}/customers/${contact.id}`}
                title={`Open ${singular.toLowerCase()} · ${contact.name}`}
                className="rounded border border-success/30 bg-success/10 px-1 py-px text-[10px] leading-none font-medium text-success transition-colors hover:bg-success/20"
              >
                {singular}
              </Link>
            ) : (
              <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1 py-px text-[10px] leading-none font-medium text-amber-600 dark:text-amber-400">
                Not a lead
              </span>
            )}
          </span>
        }
        actions={
          <>
            <CallLogDialog
              slug={slug}
              projectId={ctx.project.id}
              lookups={clientLookups(lookups)}
              tz={ctx.tz}
              defaultWhen={toZonedInput(now, ctx.tz)}
              repeat={{
                phone: call.phone,
                contact_name: name === call.phone ? null : name,
                handled_by: latest.handled_by,
                branch_id: call.branch_id,
              }}
              trigger={
                <Button>
                  <PlusIcon /> Log another call
                </Button>
              }
            />
            {!lead && !contact && (
              <CreateLeadFromCallButton slug={slug} callId={call.id} />
            )}
            {ctx.canDelete && (
              <DeleteCallButton
                slug={slug}
                callId={call.id}
                nextHref={
                  nextAfterDelete
                    ? `${base}/call-logs/${nextAfterDelete.id}`
                    : `${base}/call-logs`
                }
              />
            )}
          </>
        }
      />

      <dl className="mb-4 grid grid-cols-2 overflow-hidden rounded-lg border bg-card shadow-xs sm:grid-cols-3 lg:grid-cols-5">
        {stats.map(([label, value]) => (
          <div
            key={label}
            className="border-b px-4 py-3 last:border-b-0 sm:border-r lg:border-b-0 lg:last:border-r-0"
          >
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 truncate font-semibold tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Panel
          title={
            history.length > 1
              ? `Call ${position} of ${history.length}`
              : "Call details"
          }
          icon={PhoneCallIcon}
          className="lg:order-last"
          action={<CallBadge status={call.status} />}
        >
          <dl className="space-y-3 text-sm">
            {details.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="truncate text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          {recording && (
            <div className="mt-4 space-y-1.5">
              <div className="text-xs font-medium text-muted-foreground">
                Recording
              </div>
              {call.recording_path ? (
                <audio
                  controls
                  preload="none"
                  src={recording}
                  className="h-9 w-full"
                />
              ) : (
                <Button variant="outline" size="sm" asChild>
                  <a href={recording} target="_blank" rel="noopener noreferrer">
                    <ExternalLinkIcon /> Open recording
                  </a>
                </Button>
              )}
            </div>
          )}
          <div className="mt-4 space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">
              Remarks
            </div>
            {call.remarks ? (
              <p className="rounded-lg bg-muted/50 p-3 text-sm whitespace-pre-wrap">
                {call.remarks}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                No remarks for this call.
              </p>
            )}
          </div>
        </Panel>

        <Panel
          title="Call history"
          icon={HistoryIcon}
          className="lg:col-span-2"
          bodyClassName={history.length ? "p-0" : undefined}
          action={
            <span className="text-sm text-muted-foreground">
              {history.length}
            </span>
          }
        >
          {history.length === 0 ? (
            <EmptyState className="py-5">
              No other calls with this number.
            </EmptyState>
          ) : (
            <ol className="divide-y">
              {history.map((c, i) => {
                const current = c.id === call.id;
                const Icon =
                  c.direction === "incoming"
                    ? PhoneIncomingIcon
                    : PhoneOutgoingIcon;
                return (
                  <li key={c.id}>
                    <Link
                      href={`${base}/call-logs/${c.id}`}
                      replace
                      scroll={false}
                      aria-current={current ? "page" : undefined}
                      className={cn(
                        "flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50",
                        current &&
                          "bg-primary/5 shadow-[inset_3px_0_0_var(--color-primary)] hover:bg-primary/8",
                      )}
                    >
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-medium">
                            {fmt.dateTime(c.called_at, ctx.tz)}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            #{history.length - i}
                          </span>
                        </div>
                        <div className="truncate text-xs text-muted-foreground capitalize">
                          {[
                            c.direction,
                            formatDuration(c.duration_seconds),
                            c.handled_by,
                            c.agent_status?.toLowerCase(),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                        {c.remarks && (
                          <p className="mt-1 line-clamp-2 text-xs whitespace-pre-wrap text-foreground/80">
                            {c.remarks}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {(c.recording_path || c.recording_url) && (
                          <FileAudioIcon
                            className="size-4 text-muted-foreground"
                            aria-label="Has recording"
                          />
                        )}
                        <CallBadge status={c.status} />
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
      </div>
    </>
  );
}
