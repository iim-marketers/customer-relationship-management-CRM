import "server-only";
import { UserError } from "@/lib/errors";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Branch, Member, MemberRole, Profile, Project, Service, Source, Stage } from "@/lib/types";

type SessionUser = { id: string; email: string | undefined };

async function sessionUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const user: SessionUser | null = claims?.sub ? { id: claims.sub, email: claims.email } : null;
  return { supabase, user };
}

export const requireUser = cache(async (next?: string) => {
  const { supabase, user } = await sessionUser();
  if (!user) {
    redirect(next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in");
  }
  return { supabase, user };
});

export const getProjectContext = cache(async (slug: string) => {
  const { supabase, user } = await sessionUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/p/${slug}/dashboard`)}`);

  const { data: member } = await supabase
    .from("project_members")
    .select(
      "role, branch_id, is_active, profile:profiles(id, full_name, email), project:projects!inner(id, name, slug, industry, contact_label, logo_url, timezone, created_at)",
    )
    .eq("user_id", user.id)
    .eq("project.slug", slug)
    .maybeSingle<{ role: MemberRole; branch_id: string | null; is_active: boolean; profile: Profile | null; project: Project }>();

  if (!member || !member.is_active || !member.project) redirect("/projects");

  const { project, role } = member;
  return {
    supabase,
    user,
    project,
    role,
    profile: member.profile,
    isAdmin: role === "owner" || role === "admin",
    canDelete: role !== "agent",
    isAgent: role === "agent",
    tz: project.timezone,
    base: `/p/${project.slug}`,
  };
});

export type ProjectContext = Awaited<ReturnType<typeof getProjectContext>>;

export const getLookups = cache(async (slug: string) => {
  const { supabase, project, user, isAgent } = await getProjectContext(slug);
  const [stages, sources, services, branches, members] = await Promise.all([
    supabase.from("lead_stages").select("id, name, color, position, kind").eq("project_id", project.id).order("position"),
    supabase.from("lead_sources").select("id, name, is_active").eq("project_id", project.id).order("name"),
    supabase.from("services").select("id, name, category, is_active").eq("project_id", project.id).order("name"),
    supabase.from("branches").select("id, name, code, city, address, phone, is_active").eq("project_id", project.id).order("name"),
    supabase
      .from("project_members")
      .select("project_id, user_id, role, branch_id, is_active, created_at, profile:profiles(id, full_name, email)")
      .eq("project_id", project.id)
      .order("created_at"),
  ]);

  const memberList = (members.data ?? []) as unknown as Member[];
  return {
    stages: (stages.data ?? []) as Stage[],
    sources: (sources.data ?? []) as Source[],
    services: (services.data ?? []) as Service[],
    branches: (branches.data ?? []) as Branch[],
    multiBranch: (branches.data ?? []).length > 1,
    soleBranchId: branches.data?.length === 1 ? (branches.data[0].id as string) : null,
    members: memberList,
    agentId: isAgent ? user.id : null,
    memberName: (id: string | null | undefined) => {
      if (!id) return "Unassigned";
      const m = memberList.find((x) => x.user_id === id);
      return m?.profile?.full_name || m?.profile?.email || "Unknown";
    },
  };
});

export type Lookups = Awaited<ReturnType<typeof getLookups>>;

export function clientLookups(l: Lookups) {
  return {
    stages: l.stages,
    sources: l.sources,
    services: l.services,
    branches: l.branches,
    multiBranch: l.multiBranch,
    soleBranchId: l.soleBranchId,
    agentId: l.agentId,
    members: l.members
      .filter((m) => m.is_active)
      .map((m) => ({ id: m.user_id, name: m.profile?.full_name || m.profile?.email || "Unknown", email: m.profile?.email ?? null, role: m.role })),
  };
}

export type ClientLookups = ReturnType<typeof clientLookups>;

export async function authorizeProject(slug: string, opts: { admin?: boolean; manager?: boolean } = {}) {
  const ctx = await getProjectContext(slug);
  if (opts.admin && !ctx.isAdmin) throw new UserError("Only project admins can do this.");
  if (opts.manager && !ctx.canDelete) throw new UserError("You don't have permission to do this.");
  return ctx;
}
