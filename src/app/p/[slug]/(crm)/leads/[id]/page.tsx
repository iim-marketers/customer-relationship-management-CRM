import { io } from "next/cache";
import {
  ArrowRightIcon,
  BellIcon,
  CalendarIcon,
  CalendarPlusIcon,
  CheckIcon,
  CircleDashedIcon,
  ClipboardCheckIcon,
  PencilIcon,
  PhoneIcon,
  PhoneIncomingIcon,
  PhoneOutgoingIcon,
  PlayIcon,
  PlusIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppointmentStatusMenu } from "@/components/crm/appointment-status-menu";
import { CallBadge } from "@/components/crm/badges";
import { AppointmentDialog } from "@/components/crm/dialogs/appointment-dialog";
import { LeadFormDialog } from "@/components/crm/dialogs/lead-form-dialog";
import { TaskDialog } from "@/components/crm/dialogs/task-dialog";
import { PageCrumb } from "@/components/crm/page-crumb";
import { PageHeader } from "@/components/crm/page-header";
import { Panel } from "@/components/crm/panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CenteredTabsList } from "@/components/crm/centered-tabs-list";
import { ResettingTabs } from "@/components/crm/resetting-tabs";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmt, formatDuration, toZonedInput } from "@/lib/dates";
import { clientLookups, getLookups, getProjectContext } from "@/lib/project";
import { recordingLinks } from "@/lib/recordings";
import type { Activity, Appointment, CallLog, Lead, Task } from "@/lib/types";
import { cn, initials } from "@/lib/utils";
import { LeadCallLogProvider, LeadStageMenu } from "../lead-stage-menu";
import {
  ContactLink,
  ConvertButton,
  DeleteEnquiryButton,
  DeleteLeadButton,
  DeleteTaskButton,
  FollowUpEditor,
  NoteComposer,
  TaskCheck,
} from "./lead-widgets";

export const metadata: Metadata = { title: "Lead" };

type Props = { params: Promise<{ slug: string; id: string }> };

export default function LeadPage(props: Props) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4 pt-3">
          <Skeleton className="h-10 w-72 rounded-md" />
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
            <Skeleton className="h-[32rem] rounded-md" />
            <Skeleton className="h-96 rounded-md" />
          </div>
        </div>
      }
    >
      <LeadDetail {...props} />
    </Suspense>
  );
}

async function LeadDetail({ params }: Props) {
  const { slug, id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await getProjectContext(slug);
  const { supabase, project, tz, base, user } = ctx;

  const [lookups, { data: lead }, activities, appointments, tasks] = await Promise.all([
    getLookups(slug),
    supabase
      .from("leads")
      .select("*")
      .eq("id", id)
      .eq("project_id", project.id)
      .maybeSingle<Lead>(),
    supabase
      .from("lead_activities")
      .select("id, type, body, created_at, author:profiles(full_name, email)")
      .eq("lead_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("appointments")
      .select("*")
      .eq("lead_id", id)
      .order("scheduled_at", { ascending: false }),
    supabase
      .from("tasks")
      .select("id, title, notes, due_at, lead_id, assigned_to, completed_at")
      .eq("lead_id", id)
      .order("due_at"),
  ]);
  if (!lead) notFound();

  const phoneKey = lead.phone?.replace(/\D/g, "").slice(-10);
  const calls = await (phoneKey && phoneKey.length >= 7
    ? supabase
        .from("call_logs")
        .select("*")
        .eq("project_id", project.id)
        .or(`lead_id.eq.${id},phone.ilike.%${phoneKey}`)
        .order("called_at", { ascending: false })
        .limit(20)
    : supabase
        .from("call_logs")
        .select("*")
        .eq("lead_id", id)
        .order("called_at", { ascending: false })
        .limit(20));

  const cl = clientLookups(lookups);
  const singular = project.contact_label.replace(/s$/, "");
  await io();
  const now = new Date();
  const nextHour =
    toZonedInput(new Date(now.getTime() + 3600_000), tz).slice(0, 14) + "00";
  const overdue =
    lead.follow_up_at &&
    !lead.contact_id &&
    lead.follow_up_at < now.toISOString();
  const find = <T extends { id: string; name: string }>(
    rows: T[],
    v: string | null,
  ) => rows.find((r) => r.id === v)?.name;

  const callRows = (calls.data ?? []) as CallLog[];
  const recordings = await recordingLinks(supabase, callRows);
  const apptRows = (appointments.data ?? []) as Appointment[];
  const taskRows = (tasks.data ?? []) as Task[];
  const activityRows = (activities.data ?? []) as unknown as Activity[];
  const openTasks = taskRows.filter((t) => !t.completed_at).length;
  const owner = cl.members.find((m) => m.id === lead.assigned_to);

  const fields: [string, React.ReactNode][] = [
    [
      "Phone",
      lead.phone ? (
        <a href={`tel:${lead.phone}`} className="text-info hover:underline">
          {lead.phone}
        </a>
      ) : (
        "—"
      ),
    ],
    [
      "Email",
      lead.email ? (
        <a href={`mailto:${lead.email}`} className="text-info hover:underline">
          {lead.email}
        </a>
      ) : (
        "—"
      ),
    ],
    [
      "Salesperson",
      owner ? (
        <span className="flex min-w-0 items-center gap-2">
          <span className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
            {initials(owner.name)}
          </span>
          <span className="truncate">{owner.name}</span>
        </span>
      ) : (
        "Unassigned"
      ),
    ],
    ["Source", find(lookups.sources, lead.source_id) ?? "—"],
    ["Service", find(lookups.services, lead.service_id) ?? "—"],
    ...(lookups.multiBranch
      ? [
          ["Branch", find(lookups.branches, lead.branch_id) ?? "—"] as [
            string,
            React.ReactNode,
          ],
        ]
      : []),
  ];

  const messages: Message[] = [
    ...activityRows.map((a) => ({
      id: a.id,
      author: a.author?.full_name ?? a.author?.email ?? "System",
      at: a.created_at,
      body: a.body,
      type: a.type,
    })),
    ...(lead.notes
      ? [
          {
            id: "enquiry",
            author: "Original enquiry",
            at: lead.created_at,
            body: lead.notes,
            type: "enquiry" as const,
          },
        ]
      : []),
  ];

  const stageId = new Map(lookups.stages.map((s) => [s.name, s.id]));
  const moves = messages
    .filter((m) => m.type === "stage_change")
    .map((m) => ({ at: m.at, match: MOVE.exec(m.body) }))
    .filter((m) => m.match)
    .sort((a, b) => a.at.localeCompare(b.at));
  const visits: Visit[] = [];
  let since = lead.created_at;
  let inStage = moves.length ? stageId.get(moves[0].match![1]) : lead.stage_id;
  for (const m of moves) {
    if (inStage) visits.push({ stageId: inStage, from: since, to: m.at });
    inStage = stageId.get(m.match![2]);
    since = m.at;
  }
  visits.push({ stageId: lead.stage_id, from: since, to: null });

  const currentIndex = lookups.stages.findIndex((s) => s.id === lead.stage_id);
  const visited = new Set(visits.map((v) => v.stageId));
  const viewable = (i: number) =>
    i <= currentIndex || visited.has(lookups.stages[i].id);
  const nowIso = now.toISOString();

  const history = [
    { value: "tasks", label: "Tasks", count: openTasks },
    { value: "appointments", label: "Appointments", count: apptRows.length },
    { value: "calls", label: "Calls", count: callRows.length },
  ];

  return (
    <>
      <PageCrumb label={lead.name} />
      <PageHeader
        title={lead.name}
        description={
          <>
            Added {fmt.dateTime(lead.created_at, tz)}
            {lead.enquiry_count > 1 && (
              <span className="font-medium text-warning">
                {" "}
                · Enquired {lead.enquiry_count} times
              </span>
            )}
          </>
        }
        actions={
          <>
            <LeadFormDialog
              slug={slug}
              tz={tz}
              lookups={cl}
              lead={lead}
              trigger={
                <Button variant="outline">
                  <PencilIcon /> Edit
                </Button>
              }
            />
            <TaskDialog
              slug={slug}
              projectId={project.id}
              contactLabel={project.contact_label}
              lookups={cl}
              currentUserId={user.id}
              defaultDue={nextHour}
              lead={{
                kind: "lead",
                id: lead.id,
                name: lead.name,
                phone: lead.phone,
              }}
              trigger={
                <Button variant="outline">
                  <PlusIcon /> Task
                </Button>
              }
            />
            <AppointmentDialog
              slug={slug}
              projectId={project.id}
              contactLabel={project.contact_label}
              lookups={cl}
              defaultWhen={nextHour}
              record={{
                kind: "lead",
                id: lead.id,
                name: lead.name,
                phone: lead.phone,
              }}
              defaults={{
                branch_id: lead.branch_id,
                service_id: lead.service_id,
                assigned_to: lead.assigned_to,
              }}
              trigger={
                <Button variant="outline">
                  <CalendarPlusIcon /> Book appointment
                </Button>
              }
            />
            {lead.contact_id ? (
              <ContactLink
                href={`${base}/customers/${lead.contact_id}`}
                label={singular.toLowerCase()}
              />
            ) : (
              <ConvertButton
                slug={slug}
                leadId={lead.id}
                label={singular.toLowerCase()}
              />
            )}
            {ctx.canDelete && (
              <DeleteLeadButton slug={slug} leadId={lead.id} name={lead.name} />
            )}
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
        <Panel className="min-w-0" bodyClassName="p-0">
          <ResettingTabs initialValue={lead.stage_id} className="gap-0">
            <div className="border-b p-3">
              <CenteredTabsList className="h-auto w-full justify-start overflow-x-auto p-1 [scrollbar-width:none]">
                {lookups.stages.map((s, i) => {
                  const skipped = i < currentIndex && !visited.has(s.id);
                  return (
                    <TabsTrigger
                      key={s.id}
                      value={s.id}
                      disabled={!viewable(i)}
                      title={skipped ? `${s.name} was skipped` : undefined}
                      className={cn(
                        "flex-1 gap-1.5 px-3 py-1.5 font-normal data-active:font-medium",
                        skipped &&
                          "text-muted-foreground/70 line-through decoration-muted-foreground/50",
                      )}
                    >
                      {skipped && (
                        <CircleDashedIcon className="size-3.5 text-muted-foreground/70" />
                      )}
                      {i < currentIndex && !skipped && (
                        <CheckIcon className="size-3.5 text-primary" />
                      )}
                      {i > currentIndex && viewable(i) && (
                        <CheckIcon className="size-3.5 text-muted-foreground" />
                      )}
                      {i === currentIndex && (
                        <span className="size-1.5 rounded-full bg-primary" />
                      )}
                      {s.name}
                      {skipped && <span className="sr-only">(skipped)</span>}
                    </TabsTrigger>
                  );
                })}
              </CenteredTabsList>
            </div>

            {lookups.stages
              .filter((_, i) => viewable(i))
              .map((s) => {
                const isCurrent = s.id === lead.stage_id;
                const allVisits = visits.filter((v) => v.stageId === s.id);
                const stageVisits = allVisits
                  .map((v) => ({
                    ...v,
                    items: messages.filter(
                      (m) => m.at >= v.from && m.at <= (v.to ?? nowIso),
                    ),
                  }))
                  .filter((v) => v.items.some((m) => SHOWN_TYPES.has(m.type)))
                  .reverse();
                return (
                  <TabsContent key={s.id} value={s.id} className="p-5">
                    {isCurrent && (
                      <div className="mb-6">
                        <NoteComposer
                          slug={slug}
                          leadId={lead.id}
                          enquiry={
                            lead.contact_id
                              ? undefined
                              : {
                                  sources: lookups.sources,
                                  sourceId: lead.source_id,
                                }
                          }
                        />
                      </div>
                    )}
                    {allVisits.length === 0 ? (
                      <p className="py-16 text-center text-sm text-muted-foreground">
                        This lead skipped the {s.name} stage.
                      </p>
                    ) : stageVisits.length === 0 ? (
                      <p className="py-16 text-center text-sm text-muted-foreground">
                        No notes, enquiries, calls or appointments in this stage yet.
                      </p>
                    ) : (
                      <div className="space-y-8">
                        {stageVisits.map((v) => (
                          <section key={v.from}>
                            <h3 className="mb-3 border-b pb-2 text-sm font-medium">
                              {fmt.dateTime(v.from, tz)} –{" "}
                              {v.to ? fmt.dateTime(v.to, tz) : "now"}
                            </h3>
                            <ol className="space-y-3">
                              {v.items.map((m) => (
                                <ActivityItem
                                  key={m.id}
                                  m={m}
                                  tz={tz}
                                  onDelete={
                                    ctx.canDelete &&
                                    m.type === "enquiry" &&
                                    m.id !== "enquiry" ? (
                                      <DeleteEnquiryButton
                                        slug={slug}
                                        activityId={m.id}
                                      />
                                    ) : null
                                  }
                                />
                              ))}
                            </ol>
                          </section>
                        ))}
                      </div>
                    )}
                  </TabsContent>
                );
              })}
          </ResettingTabs>
        </Panel>

        <aside className="order-first flex min-w-0 flex-col gap-4 xl:order-none">
          <Panel title="Details">
            <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-3 text-sm">
              <div className="contents">
                <dt className="text-muted-foreground">Status</dt>
                <dd className="min-w-0">
                  <LeadCallLogProvider slug={slug} tz={tz} lookups={cl}>
                    <LeadStageMenu
                      slug={slug}
                      tz={tz}
                      lead={lead}
                      stages={lookups.stages}
                    />
                  </LeadCallLogProvider>
                </dd>
              </div>
              {fields.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="min-w-0 truncate font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <Panel
            title="Next follow-up"
            icon={BellIcon}
            action={overdue && <Badge variant="destructive">Overdue</Badge>}
          >
            <FollowUpEditor
              key={lead.follow_up_at ?? "none"}
              slug={slug}
              leadId={lead.id}
              tz={tz}
              value={toZonedInput(lead.follow_up_at, tz)}
            />
          </Panel>

          <Panel className="flex-1" bodyClassName="p-0">
            <Tabs defaultValue="tasks" className="gap-0">
              <div className="border-b p-3">
                <TabsList className="h-auto w-full p-1">
                  {history.map((h) => (
                    <TabsTrigger
                      key={h.value}
                      value={h.value}
                      className="flex-1 gap-1.5 px-2 py-1.5 font-normal data-active:font-medium"
                    >
                      {h.label}
                      {h.count > 0 && (
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {h.count}
                        </span>
                      )}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </div>

              <TabsContent value="tasks">
                {taskRows.length === 0 ? (
                  <RecordsEmpty icon={ClipboardCheckIcon}>
                    No tasks yet
                  </RecordsEmpty>
                ) : (
                  <ul className="divide-y">
                    {taskRows.map((t) => {
                      const late = !t.completed_at && t.due_at < nowIso;
                      return (
                        <li
                          key={t.id}
                          className="flex items-start gap-3 px-4 py-3"
                        >
                          <span className="pt-0.5">
                            <TaskCheck
                              slug={slug}
                              taskId={t.id}
                              done={!!t.completed_at}
                            />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                "truncate text-sm font-medium",
                                t.completed_at &&
                                  "text-muted-foreground line-through",
                              )}
                            >
                              {t.title}
                            </p>
                            <p
                              className={cn(
                                "mt-0.5 text-xs",
                                late
                                  ? "text-destructive"
                                  : "text-muted-foreground",
                              )}
                            >
                              {t.completed_at
                                ? "Done"
                                : late
                                  ? "Overdue"
                                  : "Due"}{" "}
                              · {fmt.dateTime(t.due_at, tz)}
                            </p>
                          </div>
                          <span className="-my-1">
                            <DeleteTaskButton
                              slug={slug}
                              taskId={t.id}
                              title={t.title}
                            />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </TabsContent>

              <TabsContent value="appointments">
                {apptRows.length === 0 ? (
                  <RecordsEmpty icon={CalendarIcon}>
                    No appointments yet
                  </RecordsEmpty>
                ) : (
                  <ul className="divide-y">
                    {apptRows.map((a) => (
                      <li
                        key={a.id}
                        className="flex items-center gap-3 px-4 py-3"
                      >
                        <RecordIcon icon={CalendarIcon} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {fmt.dateTime(a.scheduled_at, tz)}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {[
                              lookups.multiBranch &&
                                find(lookups.branches, a.branch_id),
                              find(lookups.services, a.service_id),
                            ]
                              .filter(Boolean)
                              .join(" · ") || `${a.duration_minutes} min`}
                          </p>
                        </div>
                        <AppointmentStatusMenu
                          slug={slug}
                          id={a.id}
                          status={a.status}
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>

              <TabsContent value="calls">
                {callRows.length === 0 ? (
                  <RecordsEmpty icon={PhoneIcon}>
                    No calls logged for this number
                  </RecordsEmpty>
                ) : (
                  <ul className="divide-y">
                    {callRows.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-center gap-3 px-4 py-3"
                      >
                        <RecordIcon
                          icon={
                            c.direction === "incoming"
                              ? PhoneIncomingIcon
                              : PhoneOutgoingIcon
                          }
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium capitalize">
                            {c.direction} ·{" "}
                            <span className="font-normal text-muted-foreground">
                              {formatDuration(c.duration_seconds)}
                            </span>
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {fmt.dateTime(c.called_at, tz)}
                          </p>
                          {c.remarks && (
                            <p className="mt-1 line-clamp-2 text-xs whitespace-pre-wrap">
                              {c.remarks}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <CallBadge status={c.status} />
                          {recordings.has(c.id) && (
                            <Button variant="ghost" size="icon-sm" asChild>
                              <a
                                href={recordings.get(c.id)}
                                target="_blank"
                                rel="noreferrer"
                                aria-label="Play recording"
                              >
                                <PlayIcon />
                              </a>
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>
            </Tabs>
          </Panel>
        </aside>
      </div>
    </>
  );
}

const MOVE = /^Moved from (.+) to (.+)$/;
const SHOWN_TYPES = new Set<Activity["type"]>(["note", "enquiry", "call", "appointment"]);

type Message = {
  id: string;
  author: string;
  at: string;
  body: string;
  type: Activity["type"];
};
type Visit = { stageId: string; from: string; to: string | null };

function ActivityItem({
  m,
  tz,
  onDelete,
}: {
  m: Message;
  tz: string;
  onDelete?: React.ReactNode;
}) {
  const time = (
    <span className="shrink-0 text-xs text-muted-foreground">
      {fmt.dateTime(m.at, tz)}
    </span>
  );
  if (m.type !== "note" && m.type !== "enquiry") {
    const move = m.type === "stage_change" ? MOVE.exec(m.body) : null;
    return (
      <li className="flex items-start text-sm text-muted-foreground">
        <span className="grid size-7 shrink-0 place-items-center">
          <span className="size-1.5 rounded-full bg-muted-foreground/50" />
        </span>
        <p className="min-w-0 flex-1 pt-1 break-words">
          {move ? (
            <>
              {move[1]} <ArrowRightIcon className="inline size-3.5" />{" "}
              <span className="font-medium text-foreground">{move[2]}</span>
            </>
          ) : (
            m.body
          )}
          <span className="text-xs"> · {m.author}</span>
        </p>
        <span className="pt-1">{time}</span>
      </li>
    );
  }
  return (
    <li className="flex gap-3">
      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-[10px] font-bold text-secondary-foreground">
        {initials(m.author)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 text-sm">
          <span className="font-medium">
            {m.author}
            {m.type === "enquiry" && (
              <span className="font-normal text-muted-foreground">
                {" "}
                · enquiry
              </span>
            )}
          </span>
          <span className="flex items-center gap-1">
            {time}
            {onDelete}
          </span>
        </div>
        <p className="mt-1 rounded-lg bg-muted/60 px-3 py-2 text-sm whitespace-pre-wrap break-words">
          {m.body}
        </p>
      </div>
    </li>
  );
}

function RecordIcon({
  icon: Icon,
}: {
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
      <Icon className="size-4" />
    </span>
  );
}

function RecordsEmpty({
  icon: Icon,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-sm text-muted-foreground">
      <Icon className="size-5 opacity-60" />
      {children}
    </div>
  );
}
