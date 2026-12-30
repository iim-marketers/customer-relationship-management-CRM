import {
  BuildingIcon,
  ListOrderedIcon,
  MegaphoneIcon,
  PackageIcon,
  SlidersHorizontalIcon,
  UsersRoundIcon,
  WebhookIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/crm/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { loadMetaFlow } from "@/lib/meta-flow";
import { getLookups, getProjectContext } from "@/lib/project";
import type { IntegrationRow } from "@/lib/types";
import { cn } from "@/lib/utils";
import { IntegrationsSection } from "./integrations-section";
import { MasterList, type MasterRow } from "./master-list";
import { MembersSection, type MemberRow } from "./members-section";
import { ProfileSection } from "./profile-section";
import { SettingsNav } from "./settings-nav";

export const metadata: Metadata = { title: "Settings" };

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ tab?: string; meta?: string }>;
};

const SECTIONS = [
  { key: "users", group: "Team", title: "Users & roles", icon: UsersRoundIcon },
  { key: "branches", group: "Team", title: "Branches", icon: BuildingIcon },
  {
    key: "stages",
    group: "Pipeline",
    title: "Pipeline stages",
    icon: ListOrderedIcon,
  },
  {
    key: "sources",
    group: "Pipeline",
    title: "Lead sources",
    icon: MegaphoneIcon,
  },
  { key: "services", group: "Pipeline", title: "Services", icon: PackageIcon },
  {
    key: "api",
    group: "Project",
    title: "Integrations / API",
    icon: WebhookIcon,
  },
  {
    key: "profile",
    group: "Project",
    title: "Project profile",
    icon: SlidersHorizontalIcon,
  },
] as const;

const GROUPS = ["Team", "Pipeline", "Project"] as const;

type SectionKey = (typeof SECTIONS)[number]["key"];

export default function SettingsPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <Settings params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Settings({ params, searchParams }: Props) {
  const { slug } = await params;
  const { tab, meta } = await searchParams;
  const ctx = await getProjectContext(slug);
  if (ctx.isAgent) redirect(`${ctx.base}/dashboard`);
  const lookupsPromise = getLookups(slug);
  const active: SectionKey = SECTIONS.some((s) => s.key === tab)
    ? (tab as SectionKey)
    : "users";

  const [{ data: secret }, { data: integrationData }] = ctx.isAdmin
    ? await Promise.all([
        ctx.supabase
          .from("project_secrets")
          .select("api_key")
          .eq("project_id", ctx.project.id)
          .maybeSingle(),
        ctx.supabase
          .from("lead_integrations")
          .select(
            "id, kind, name, public_id, secret, source, service_id, branch_id, allowed_domains, success_message, redirect_url, is_active, lead_count, last_lead_at, last_test_at, created_at, meta_page:meta_pages(page_id, page_name, needs_reconnect), meta_pending:meta_pending_leads(leadgen_id)",
          )
          .eq("project_id", ctx.project.id)
          .order("created_at"),
      ])
    : [{ data: null }, { data: null }];
  const integrations = (integrationData ?? []) as unknown as IntegrationRow[];
  const lookups = await lookupsPromise;
  const metaFlow = active === "api" && ctx.isAdmin && meta ? await loadMetaFlow(ctx, meta) : null;

  const counts: Record<SectionKey, number | null> = {
    users: lookups.members.length,
    branches: lookups.branches.length,
    stages: lookups.stages.length,
    sources: lookups.sources.length,
    services: lookups.services.length,
    api: ctx.isAdmin ? integrations.filter((i) => i.is_active).length : null,
    profile: null,
  };

  const members: MemberRow[] = lookups.members.map((m) => ({
    user_id: m.user_id,
    name: m.profile?.full_name || m.profile?.email || "Unknown",
    email: m.profile?.email ?? null,
    role: m.role,
    branch_id: m.branch_id,
    is_active: m.is_active,
  }));

  const section = SECTIONS.find((s) => s.key === active)!;
  const href = (key: string) => `${ctx.base}/settings?tab=${key}`;

  return (
    <div>
      <PageHeader
        title={ctx.isAdmin ? "Admin Settings" : "Settings"}
        description={
          ctx.isAdmin
            ? "Master data, team, integrations and project configuration."
            : "You can view settings and set passwords for agents. Ask a project admin for other changes."
        }
      />

      <div className="grid min-w-0 grid-cols-1 overflow-clip rounded-xl border bg-card shadow-xs lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="min-w-0 border-b bg-muted/40 lg:border-r lg:border-b-0">
          <SettingsNav
            active={active}
            className="relative flex snap-x scroll-px-2 gap-1 overflow-x-auto overscroll-x-contain p-2 [scrollbar-width:none] lg:sticky lg:top-12 lg:snap-none lg:flex-col lg:gap-5 lg:overflow-visible lg:p-3 [&::-webkit-scrollbar]:hidden"
          >
            {GROUPS.map((group) => (
              <div key={group} className="flex shrink-0 gap-1 lg:flex-col">
                <div className="hidden px-2.5 pb-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase lg:block">
                  {group}
                </div>
                {SECTIONS.filter((s) => s.group === group).map((s) => {
                  const isActive = s.key === active;
                  const count = counts[s.key];
                  return (
                    <Link
                      key={s.key}
                      href={href(s.key)}
                      scroll={false}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "relative flex shrink-0 snap-start items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-background hover:text-foreground",
                        isActive &&
                          "bg-background font-medium text-foreground shadow-xs ring-1 ring-border",
                      )}
                    >
                      {isActive && (
                        <span className="absolute inset-x-2.5 -bottom-px h-0.5 rounded-full bg-primary lg:inset-x-auto lg:inset-y-2 lg:left-0 lg:h-auto lg:w-0.5" />
                      )}
                      <s.icon
                        className={cn(
                          "size-4 shrink-0",
                          isActive && "text-primary",
                        )}
                      />
                      <span className="whitespace-nowrap lg:flex-1">
                        {s.title}
                      </span>
                      {count !== null && (
                        <span
                          className={cn(
                            "min-w-5 rounded-md px-1.5 text-center text-xs tabular-nums",
                            isActive
                              ? "bg-primary/10 text-primary"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {count}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </SettingsNav>
        </aside>

        <section className="min-w-0">
          <header className="flex items-center gap-3 border-b px-4 py-3.5 sm:px-5 sm:py-4">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <section.icon className="size-4.5" />
            </span>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {section.group}
              </div>
              <h2 className="truncate text-base leading-tight font-semibold">
                {section.title}
              </h2>
            </div>
          </header>
          <div className="p-4 sm:p-5">
            {active === "users" && (
              <MembersSection
                slug={slug}
                members={members}
                branches={lookups.branches}
                multiBranch={lookups.multiBranch}
                isAdmin={ctx.isAdmin}
                viewerRole={ctx.role}
                currentUserId={ctx.user.id}
              />
            )}
            {active === "branches" && (
              <MasterList
                slug={slug}
                table="branches"
                rows={lookups.branches as unknown as MasterRow[]}
                isAdmin={ctx.isAdmin}
              />
            )}
            {active === "stages" && (
              <MasterList
                slug={slug}
                table="lead_stages"
                rows={lookups.stages as unknown as MasterRow[]}
                isAdmin={ctx.isAdmin}
              />
            )}
            {active === "sources" && (
              <MasterList
                slug={slug}
                table="lead_sources"
                rows={lookups.sources as unknown as MasterRow[]}
                isAdmin={ctx.isAdmin}
              />
            )}
            {active === "services" && (
              <MasterList
                slug={slug}
                table="services"
                rows={lookups.services as unknown as MasterRow[]}
                isAdmin={ctx.isAdmin}
              />
            )}
            {active === "api" && (
              <IntegrationsSection
                slug={slug}
                isAdmin={ctx.isAdmin}
                apiKey={secret?.api_key ?? null}
                integrations={integrations}
                metaFlow={metaFlow}
                lookups={{
                  services: lookups.services,
                  branches: lookups.branches,
                  multiBranch: lookups.multiBranch,
                  sources: lookups.sources
                    .filter((s) => s.is_active)
                    .map((s) => s.name),
                }}
              />
            )}
            {active === "profile" && (
              <ProfileSection
                project={ctx.project}
                isAdmin={ctx.isAdmin}
                isOwner={ctx.role === "owner"}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="space-y-4 pt-3">
      <Skeleton className="h-10 w-56" />
      <div className="grid grid-cols-1 overflow-hidden rounded-xl border bg-card lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="flex gap-2 overflow-hidden border-b bg-muted/40 p-2 lg:flex-col lg:border-r lg:border-b-0 lg:p-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-28 shrink-0 lg:w-full" />
          ))}
        </div>
        <div className="space-y-4 p-4 sm:p-5">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    </div>
  );
}
