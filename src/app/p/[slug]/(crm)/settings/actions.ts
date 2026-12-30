"use server";

import { randomBytes } from "node:crypto";
import { createClient as createStatelessClient, type SupabaseClient } from "@supabase/supabase-js";
import { refresh } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import {
  AGENT_PASSWORD_NOTICE,
  canChangeOwnPassword,
  canSetPasswordFor,
  changePasswordSchema,
  newPasswordSchema,
} from "@/lib/auth-rules";
import { authError, caughtError, dbError, UserError } from "@/lib/errors";
import { normalizeDomain } from "@/lib/lead-capture";
import { canReceiveLeads, decryptSecret, encryptSecret, listPages, MetaError, subscribePage, unsubscribePage } from "@/lib/meta";
import { processPending } from "@/lib/meta-leads";
import { clearMetaSession, readMetaSession } from "@/lib/meta-session";
import { authorizeProject } from "@/lib/project";
import { RECORDINGS_BUCKET } from "@/lib/recordings";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionResult, IntegrationKind, MemberRole } from "@/lib/types";
import { idOrNull, str } from "@/lib/utils";
import { MASTER_TABLES, type MasterTable } from "./master-config";

async function run<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    const result = await fn();
    if (result.ok) refresh();
    return result;
  } catch (e) {
    unstable_rethrow(e);
    return { ok: false, error: caughtError(e) };
  }
}

const LOGO_BUCKET = "project-logos";

async function pruneLogos(supabase: Pick<SupabaseClient, "storage">, projectId: string, keepUrl: string | null) {
  const storage = supabase.storage.from(LOGO_BUCKET);
  const { data } = await storage.list(projectId);
  const stale = (data ?? [])
    .map((f) => `${projectId}/${f.name}`)
    .filter((path) => !keepUrl || storage.getPublicUrl(path).data.publicUrl !== keepUrl);
  if (stale.length) {
    const { error } = await storage.remove(stale);
    if (error) console.error("pruneLogos:", error.message);
  }
}

async function emptyFolder(supabase: Pick<SupabaseClient, "storage">, bucket: string, folder: string) {
  const storage = supabase.storage.from(bucket);
  for (;;) {
    const { data, error } = await storage.list(folder, { limit: 1000 });
    if (error || !data?.length) return;
    const { error: removeError } = await storage.remove(data.map((f) => `${folder}/${f.name}`));
    if (removeError) return console.error(`emptyFolder(${bucket}):`, removeError.message);
  }
}

export async function updateProjectProfile(slug: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const name = str(formData.get("name"));
    if (!name || name.length < 2) return { ok: false, error: "Project name must be at least 2 characters" };

    const timezone = str(formData.get("timezone")) ?? ctx.project.timezone;
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    } catch {
      return { ok: false, error: "Unknown timezone" };
    }

    const logo = str(formData.get("logo_url"));
    if (logo && !/^https?:\/\//i.test(logo)) return { ok: false, error: "Logo URL must start with http:// or https://" };

    const { error } = await ctx.supabase
      .from("projects")
      .update({
        name,
        contact_label: str(formData.get("contact_label")) ?? "Customers",
        industry: idOrNull(formData.get("industry")),
        logo_url: logo,
        timezone,
      })
      .eq("id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    await pruneLogos(ctx.supabase, ctx.project.id, logo);
    return { ok: true, message: "Project updated" };
  });
}

export async function deleteProject(slug: string, confirmSlug: string) {
  const result = await run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    if (ctx.role !== "owner") return { ok: false, error: "Only owners can delete a project." };
    if (confirmSlug.trim() !== ctx.project.slug) return { ok: false, error: "Type the project slug exactly to confirm." };
    if (!process.env.SUPABASE_SECRET_KEY) {
      return { ok: false, error: "Deleting a CRM needs SUPABASE_SECRET_KEY in your environment (.env). Add it and restart the server." };
    }
    const admin = createAdminClient();

    const { data: members, error: membersError } = await admin
      .from("project_members")
      .select("user_id")
      .eq("project_id", ctx.project.id);
    if (membersError) return { ok: false, error: dbError(membersError) };

    const { error } = await ctx.supabase.from("projects").delete().eq("id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    await pruneLogos(admin, ctx.project.id, null);
    await emptyFolder(admin, RECORDINGS_BUCKET, ctx.project.id);

    await ctx.supabase.auth.signOut();
    for (const { user_id } of members ?? []) {
      const { error: userError } = await admin.auth.admin.deleteUser(user_id);
      if (userError) console.error(`deleteProject: couldn't delete user ${user_id}:`, userError.message);
    }
    return { ok: true };
  });
  if (result.ok) redirect("/");
  return result;
}

const ASSIGNABLE: MemberRole[] = ["admin", "manager", "agent"];

export async function addMember(slug: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const email = str(formData.get("email"))?.toLowerCase();
    const fullName = str(formData.get("full_name"));
    const password = String(formData.get("password") ?? "");
    const role = (str(formData.get("role")) ?? "agent") as MemberRole;
    const branchId = idOrNull(formData.get("branch_id"));

    if (!fullName) return { ok: false, error: "Enter their full name" };
    if (!email || !/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "Enter a valid email" };
    if (!ASSIGNABLE.includes(role)) return { ok: false, error: "Invalid role" };

    if (!process.env.SUPABASE_SECRET_KEY) {
      return {
        ok: false,
        error: "Adding team members needs SUPABASE_SECRET_KEY in your environment (.env). Add it and restart the server.",
      };
    }
    const admin = createAdminClient();

    if (branchId) {
      const { data: branch } = await admin.from("branches").select("id").eq("id", branchId).eq("project_id", ctx.project.id).maybeSingle();
      if (!branch) return { ok: false, error: "Unknown branch" };
    }

    const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
    let userId = existing?.id as string | undefined;

    if (userId) {
      const { data: membership } = await admin
        .from("project_members")
        .select("project_id")
        .eq("user_id", userId)
        .maybeSingle();
      if (membership) {
        return {
          ok: false,
          error:
            membership.project_id === ctx.project.id
              ? "That person is already a member of this CRM."
              : "That email is already used by another CRM. Each login belongs to one CRM, so use a different email.",
        };
      }
    } else {
      if (password.length < 8) return { ok: false, error: "New users need a password of at least 8 characters" };
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (error) return { ok: false, error: authError(error) };
      userId = data.user.id;
    }

    const { error } = await admin.from("project_members").insert({
      project_id: ctx.project.id,
      user_id: userId,
      role,
      branch_id: branchId,
    });
    if (error) return { ok: false, error: dbError(error) };
    return {
      ok: true,
      message: existing ? "Existing login added to this CRM" : "Account created — they can sign in at /sign-in",
    };
  });
}

export async function updateMember(slug: string, userId: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const role = (str(formData.get("role")) ?? "agent") as MemberRole;
    const branchId = idOrNull(formData.get("branch_id"));

    const { data: target } = await ctx.supabase
      .from("project_members")
      .select("role")
      .eq("project_id", ctx.project.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (!target) return { ok: false, error: "Member not found" };

    if (userId === ctx.user.id && role !== target.role) return { ok: false, error: "You can't change your own role." };
    if ((role === "owner" || target.role === "owner") && ctx.role !== "owner" && role !== target.role) {
      return { ok: false, error: "Only owners can grant or remove the owner role." };
    }
    if (target.role === "owner" && ctx.role !== "owner") return { ok: false, error: "Only owners can edit an owner." };

    const { error } = await ctx.supabase
      .from("project_members")
      .update({ role, branch_id: branchId })
      .eq("project_id", ctx.project.id)
      .eq("user_id", userId);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Member updated" };
  });
}

export async function setMemberActive(slug: string, userId: string, active: boolean) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    if (userId === ctx.user.id && !active) return { ok: false, error: "You can't deactivate yourself." };
    const { data: target } = await ctx.supabase
      .from("project_members")
      .select("role")
      .eq("project_id", ctx.project.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (target?.role === "owner" && ctx.role !== "owner") return { ok: false, error: "Only owners can deactivate an owner." };
    const { error } = await ctx.supabase
      .from("project_members")
      .update({ is_active: active })
      .eq("project_id", ctx.project.id)
      .eq("user_id", userId);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: active ? "Member activated" : "Member deactivated" };
  });
}

export async function removeMember(slug: string, userId: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    if (userId === ctx.user.id) return { ok: false, error: "You can't remove yourself." };
    const { data: target } = await ctx.supabase
      .from("project_members")
      .select("role")
      .eq("project_id", ctx.project.id)
      .eq("user_id", userId)
      .maybeSingle();
    if (target?.role === "owner" && ctx.role !== "owner") return { ok: false, error: "Only owners can remove an owner." };
    const { error } = await ctx.supabase.from("project_members").delete().eq("project_id", ctx.project.id).eq("user_id", userId);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Member removed" };
  });
}

const MISSING_SECRET_FOR_PASSWORDS =
  "Changing passwords needs SUPABASE_SECRET_KEY in your environment (.env). Add it and restart the server.";

export async function setMemberPassword(slug: string, userId: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { manager: true });
    if (userId === ctx.user.id) return { ok: false, error: "Use Change password in your account menu to update your own password." };

    const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

    const { data: target } = await ctx.supabase
      .from("project_members")
      .select("role, profile:profiles(full_name, email)")
      .eq("project_id", ctx.project.id)
      .eq("user_id", userId)
      .maybeSingle<{ role: MemberRole; profile: { full_name: string | null; email: string | null } | null }>();
    if (!target) return { ok: false, error: "Member not found" };
    if (!canSetPasswordFor(ctx.role, target.role)) {
      return { ok: false, error: "You can only set passwords for roles below yours. Ask an owner." };
    }

    if (!process.env.SUPABASE_SECRET_KEY) return { ok: false, error: MISSING_SECRET_FOR_PASSWORDS };
    const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password: parsed.data.password });
    if (error) return { ok: false, error: authError(error) };

    const name = target.profile?.full_name || target.profile?.email || "this member";
    return { ok: true, message: `New password set for ${name}. Share it with them securely.` };
  });
}

export async function changeOwnPassword(slug: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug);
    if (!canChangeOwnPassword(ctx.role)) return { ok: false, error: AGENT_PASSWORD_NOTICE };

    const parsed = changePasswordSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
    if (!ctx.user.email) return { ok: false, error: "Your account has no email, so the password can't be changed here." };
    if (!process.env.SUPABASE_SECRET_KEY) return { ok: false, error: MISSING_SECRET_FOR_PASSWORDS };

    const verifier = createStatelessClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: verifyError } = await verifier.auth.signInWithPassword({
      email: ctx.user.email,
      password: parsed.data.current_password,
    });
    if (verifyError) {
      return {
        ok: false,
        error: verifyError.message === "Invalid login credentials" ? "Your current password is incorrect." : authError(verifyError),
      };
    }
    await verifier.auth.signOut({ scope: "local" });

    const { error } = await createAdminClient().auth.admin.updateUserById(ctx.user.id, { password: parsed.data.password });
    if (error) return { ok: false, error: authError(error) };
    return { ok: true, message: "Your password has been changed." };
  });
}

function masterValues(table: MasterTable, formData: FormData) {
  const values: Record<string, unknown> = {};
  for (const f of MASTER_TABLES[table].fields) {
    if (f.type === "switch") values[f.name] = formData.get(f.name) === "on" || formData.get(f.name) === "true";
    else values[f.name] = str(formData.get(f.name));
  }
  return values;
}

export async function saveMasterRecord(slug: string, table: MasterTable, id: string | null, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    if (!Object.hasOwn(MASTER_TABLES, table)) return { ok: false, error: "Unknown list" };
    const values = masterValues(table, formData);
    if (!values.name) return { ok: false, error: "Name is required" };
    if (table === "lead_stages" && values.color && !/^#[0-9a-fA-F]{6}$/.test(String(values.color))) {
      return { ok: false, error: "Colour must be a hex value like #0f766e" };
    }

    if (id) {
      const { error } = await ctx.supabase.from(table).update(values).eq("id", id).eq("project_id", ctx.project.id);
      if (error) return { ok: false, error: dbError(error) };
      return { ok: true, message: "Saved" };
    }

    if (table === "lead_stages") {
      const { data: last } = await ctx.supabase
        .from("lead_stages")
        .select("position")
        .eq("project_id", ctx.project.id)
        .order("position", { ascending: false })
        .limit(1)
        .maybeSingle();
      values.position = (last?.position ?? 0) + 1;
    }
    const { error } = await ctx.supabase.from(table).insert({ project_id: ctx.project.id, ...values });
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Added" };
  });
}

export async function setMasterActive(slug: string, table: MasterTable, id: string, active: boolean) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    if (!Object.hasOwn(MASTER_TABLES, table) || !MASTER_TABLES[table].fields.some((f) => f.name === "is_active")) return { ok: false, error: "Not supported" };
    const { error } = await ctx.supabase.from(table).update({ is_active: active }).eq("id", id).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: active ? "Activated" : "Deactivated" };
  });
}

export async function deleteMasterRecord(slug: string, table: MasterTable, id: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    if (!Object.hasOwn(MASTER_TABLES, table)) return { ok: false, error: "Unknown list" };
    if (table === "lead_stages") {
      const { count } = await ctx.supabase.from("lead_stages").select("id", { count: "exact", head: true }).eq("project_id", ctx.project.id);
      if ((count ?? 0) <= 1) return { ok: false, error: "A pipeline needs at least one stage." };
    }
    const { error } = await ctx.supabase.from(table).delete().eq("id", id).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Deleted" };
  });
}

export async function moveStage(slug: string, stageId: string, direction: "up" | "down") {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const { data: stages, error } = await ctx.supabase
      .from("lead_stages")
      .select("id, position")
      .eq("project_id", ctx.project.id)
      .order("position");
    if (error) return { ok: false, error: dbError(error) };

    const list = stages ?? [];
    const i = list.findIndex((s) => s.id === stageId);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= list.length) return { ok: true };

    [list[i], list[j]] = [list[j], list[i]];
    const updates = list.map((s, idx) =>
      s.position === idx + 1
        ? null
        : ctx.supabase.from("lead_stages").update({ position: idx + 1 }).eq("id", s.id).eq("project_id", ctx.project.id),
    );
    const results = await Promise.all(updates.filter(Boolean));
    const failed = results.find((r) => r?.error);
    if (failed?.error) return { ok: false, error: dbError(failed.error) };
    return { ok: true };
  });
}

export async function rotateApiKey(slug: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const { error } = await ctx.supabase
      .from("project_secrets")
      .update({ api_key: randomBytes(24).toString("hex") })
      .eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "API key rotated — update your integrations" };
  });
}

const INTEGRATION_KINDS: IntegrationKind[] = ["website_form", "google_ads"];
const DEFAULT_SOURCE: Record<IntegrationKind, string> = { website_form: "Website", google_ads: "Google Ads", meta_ads: "Meta Ads" };

async function integrationValues(ctx: Awaited<ReturnType<typeof authorizeProject>>, kind: IntegrationKind, formData: FormData) {
  const name = str(formData.get("name"));
  if (!name) throw new UserError("Give this connection a name");
  if (name.length > 80) throw new UserError("Name must be 80 characters or fewer");
  const source = str(formData.get("source")) ?? DEFAULT_SOURCE[kind];
  if (source.length > 80) throw new UserError("Lead source must be 80 characters or fewer");

  const serviceId = idOrNull(formData.get("service_id"));
  const branchId = idOrNull(formData.get("branch_id"));
  const [service, branch] = await Promise.all([
    serviceId ? ctx.supabase.from("services").select("id").eq("id", serviceId).eq("project_id", ctx.project.id).maybeSingle() : null,
    branchId ? ctx.supabase.from("branches").select("id").eq("id", branchId).eq("project_id", ctx.project.id).maybeSingle() : null,
  ]);
  if (serviceId && !service?.data) throw new UserError("Unknown service");
  if (branchId && !branch?.data) throw new UserError("Unknown branch");

  const values: Record<string, unknown> = { name, source, service_id: serviceId, branch_id: branchId };
  if (kind !== "website_form") return values;

  const rawDomains = String(formData.get("allowed_domains") ?? "").split(/[\s,]+/).filter(Boolean);
  const domains: string[] = [];
  for (const raw of rawDomains) {
    const domain = normalizeDomain(raw);
    if (!domain) throw new UserError(`"${raw}" isn't a valid domain`);
    if (!domains.includes(domain)) domains.push(domain);
  }
  if (domains.length > 20) throw new UserError("Add at most 20 domains");

  const redirectUrl = str(formData.get("redirect_url"));
  if (redirectUrl) {
    try {
      if (!/^https?:$/.test(new URL(redirectUrl).protocol)) throw new Error();
    } catch {
      throw new UserError("Thank-you page must be a full URL starting with https://");
    }
  }
  const successMessage = str(formData.get("success_message"));
  if (successMessage && successMessage.length > 500) throw new UserError("Thank-you message must be 500 characters or fewer");

  return { ...values, allowed_domains: domains, redirect_url: redirectUrl, success_message: successMessage };
}

export async function createIntegration(slug: string, kind: IntegrationKind, formData: FormData) {
  return run<{ id: string }>(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    if (!INTEGRATION_KINDS.includes(kind)) return { ok: false, error: "Unknown integration" };
    const values = await integrationValues(ctx, kind, formData);
    const { data, error } = await ctx.supabase
      .from("lead_integrations")
      .insert({ project_id: ctx.project.id, kind, ...values })
      .select("id")
      .single();
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, data: { id: data.id as string }, message: kind === "google_ads" ? "Google Ads connection created" : "Website form created" };
  });
}

export async function updateIntegration(slug: string, id: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const { data: existing } = await ctx.supabase
      .from("lead_integrations")
      .select("kind")
      .eq("id", id)
      .eq("project_id", ctx.project.id)
      .maybeSingle();
    if (!existing) return { ok: false, error: "This connection no longer exists. Refresh the page." };
    const values = await integrationValues(ctx, existing.kind as IntegrationKind, formData);
    const { error } = await ctx.supabase.from("lead_integrations").update(values).eq("id", id).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Saved" };
  });
}

export async function setIntegrationActive(slug: string, id: string, active: boolean) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const { error } = await ctx.supabase.from("lead_integrations").update({ is_active: active }).eq("id", id).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: active ? "Connection resumed" : "Connection paused" };
  });
}

export async function rotateIntegrationSecret(slug: string, id: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const { error } = await ctx.supabase
      .from("lead_integrations")
      .update({ secret: randomBytes(24).toString("hex") })
      .eq("id", id)
      .eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Key regenerated. Update it wherever you use it." };
  });
}

export async function deleteIntegration(slug: string, id: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const { data: existing } = await ctx.supabase.from("lead_integrations").select("kind").eq("id", id).eq("project_id", ctx.project.id).maybeSingle();
    if (existing?.kind === "meta_ads") await disconnectMetaPage(id);
    const { error } = await ctx.supabase.from("lead_integrations").delete().eq("id", id).eq("project_id", ctx.project.id);
    if (error) return { ok: false, error: dbError(error) };
    return { ok: true, message: "Connection deleted" };
  });
}

async function disconnectMetaPage(integrationId: string) {
  try {
    const { data } = await createAdminClient().from("meta_pages").select("page_id, access_token").eq("integration_id", integrationId).maybeSingle();
    if (data) await unsubscribePage(data.page_id, decryptSecret(data.access_token));
  } catch (e) {
    console.error("disconnectMetaPage:", e instanceof Error ? e.message : e);
  }
}

const PAGE_TAKEN = "This Facebook Page is already connected to another CRM project.";

export async function connectMetaPage(slug: string, pageId: string, formData: FormData) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const token = await readMetaSession({ userId: ctx.user.id, projectId: ctx.project.id });
    if (!token) return { ok: false, error: "Your Facebook login has expired. Connect again." };

    const admin = createAdminClient();
    const { data: existing, error: lookupError } = await admin
      .from("meta_pages")
      .select("integration_id, integration:lead_integrations!inner(project_id)")
      .eq("page_id", pageId)
      .maybeSingle<{ integration_id: string; integration: { project_id: string } }>();
    if (lookupError) return { ok: false, error: dbError(lookupError) };
    if (existing && existing.integration.project_id !== ctx.project.id) return { ok: false, error: PAGE_TAKEN };
    const values = existing ? null : await integrationValues(ctx, "meta_ads", formData);

    let page;
    try {
      page = (await listPages(token)).find((p) => p.id === pageId);
      if (!page?.access_token || !canReceiveLeads(page)) {
        return { ok: false, error: "You need advertising access to this Facebook Page to connect it." };
      }
      await subscribePage(page.id, page.access_token);
    } catch (e) {
      if (!(e instanceof MetaError)) throw e;
      console.error("connectMetaPage:", e.message);
      return { ok: false, error: `Facebook couldn't connect this Page: ${e.message}` };
    }

    const connection = { page_name: page.name, access_token: encryptSecret(page.access_token), needs_reconnect: false, connected_at: new Date().toISOString() };
    let integrationId = existing?.integration_id;
    if (integrationId) {
      const { error } = await admin.from("meta_pages").update(connection).eq("integration_id", integrationId);
      if (error) return { ok: false, error: dbError(error) };
    } else {
      const { data, error } = await ctx.supabase
        .from("lead_integrations")
        .insert({ project_id: ctx.project.id, kind: "meta_ads", ...values })
        .select("id")
        .single();
      if (error) return { ok: false, error: dbError(error) };
      integrationId = data.id as string;
      const { error: pageError } = await admin.from("meta_pages").insert({ integration_id: integrationId, page_id: page.id, ...connection });
      if (pageError) {
        await ctx.supabase.from("lead_integrations").delete().eq("id", integrationId);
        return { ok: false, error: dbError(pageError, { unique: PAGE_TAKEN }) };
      }
    }

    await clearMetaSession();
    if (existing) {
      await processPending(admin, integrationId).catch((e) => console.error("processPending:", e));
    }
    return { ok: true, message: existing ? `${page.name} reconnected` : `${page.name} connected` };
  });
}

export async function retryMetaLeads(slug: string, id: string) {
  return run(async () => {
    const ctx = await authorizeProject(slug, { admin: true });
    const { data: existing } = await ctx.supabase
      .from("lead_integrations")
      .select("id")
      .eq("id", id)
      .eq("project_id", ctx.project.id)
      .eq("kind", "meta_ads")
      .maybeSingle();
    if (!existing) return { ok: false, error: "This connection no longer exists. Refresh the page." };
    const { done, left } = await processPending(createAdminClient(), id);
    if (left) return { ok: false, error: `${done} imported, ${left} still waiting. Reconnect Facebook, then try again.` };
    return { ok: true, message: done ? `${done} ${done === 1 ? "lead" : "leads"} imported` : "No leads waiting" };
  });
}
