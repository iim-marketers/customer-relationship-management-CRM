import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import type { IntegrationKind } from "@/lib/types";

export const DEFAULT_FORM_SUCCESS = "Thanks! We've received your details and will get in touch soon.";

export type LoadedIntegration = {
  id: string;
  project_id: string;
  kind: IntegrationKind;
  name: string;
  public_id: string;
  secret: string;
  source: string;
  branch_id: string | null;
  allowed_domains: string[];
  success_message: string | null;
  redirect_url: string | null;
  is_active: boolean;
  service: { name: string } | null;
};

export const INTEGRATION_COLUMNS =
  "id, project_id, kind, name, public_id, secret, source, branch_id, allowed_domains, success_message, redirect_url, is_active, service:services(name)";

export async function loadIntegration(admin: SupabaseClient, publicId: string, kind: IntegrationKind) {
  if (!/^[a-f0-9]{16,64}$/i.test(publicId)) return null;
  const { data } = await admin
    .from("lead_integrations")
    .select(INTEGRATION_COLUMNS)
    .eq("public_id", publicId)
    .eq("kind", kind)
    .maybeSingle();
  return (data as unknown as LoadedIntegration | null) ?? null;
}

export async function recentSubmissions(admin: SupabaseClient, integrationId: string, hash: string, minutes: number) {
  const { count } = await admin
    .from("lead_integration_events")
    .select("id", { count: "exact", head: true })
    .eq("integration_id", integrationId)
    .eq("ip_hash", hash)
    .gte("created_at", new Date(Date.now() - minutes * 60_000).toISOString());
  return count ?? 0;
}

export async function captureIntegrationLead(
  admin: SupabaseClient,
  integration: LoadedIntegration,
  lead: { name: string | null; phone: string | null; email: string | null; notes: string | null },
  meta: { externalId?: string | null; ipHash?: string | null } = {},
) {
  const { data, error } = await admin.rpc("capture_lead", {
    p_project: integration.project_id,
    p_name: lead.name,
    p_phone: lead.phone,
    p_email: lead.email,
    p_source: integration.source,
    p_service: integration.service?.name ?? null,
    p_branch_id: integration.branch_id,
    p_notes: lead.notes,
  });
  if (error) return { error };

  const result = data as { id: string; repeat: boolean };
  const { error: eventError } = await admin.from("lead_integration_events").insert({
    integration_id: integration.id,
    project_id: integration.project_id,
    external_id: meta.externalId ?? null,
    lead_id: result.id,
    repeat: result.repeat,
    ip_hash: meta.ipHash ?? null,
  });
  if (eventError && eventError.code !== "23505") console.error("lead_integration_events:", eventError.message);
  return { result };
}

export async function loadPublicForm(publicId: string) {
  let admin: SupabaseClient;
  try {
    admin = createAdminClient();
  } catch {
    return null;
  }
  const form = await loadIntegration(admin, publicId, "website_form");
  if (!form) return null;
  const { data: project } = await admin.from("projects").select("name, logo_url").eq("id", form.project_id).maybeSingle();
  if (!project) return null;
  return {
    publicId: form.public_id,
    name: form.name,
    isActive: form.is_active,
    successMessage: form.success_message,
    project: project as { name: string; logo_url: string | null },
  };
}
