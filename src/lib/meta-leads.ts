import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { captureIntegrationLead, INTEGRATION_COLUMNS, type LoadedIntegration } from "@/lib/integrations";
import { joinNotes } from "@/lib/lead-capture";
import { decryptSecret, fetchLead, MetaError, type MetaLead } from "@/lib/meta";

const LOCK_MS = 2 * 60_000;
const CONCURRENCY = 5;

export type LoadedMetaPage = { page_id: string; access_token: string; integration: LoadedIntegration };

const PAGE_COLUMNS = `page_id, access_token, integration:lead_integrations!inner(${INTEGRATION_COLUMNS})`;

export async function loadMetaPages(admin: SupabaseClient, by: "page_id" | "integration_id", ids: string[]) {
  const { data, error } = await admin.from("meta_pages").select(PAGE_COLUMNS).in(by, ids);
  if (error) throw error;
  return data as unknown as LoadedMetaPage[];
}

const NAME = ["full_name"];
const PHONE = ["phone_number", "work_phone_number", "phone", "mobile_number", "whatsapp_number"];
const EMAIL = ["email", "work_email"];

const label = (key: string) => key.replace(/_+/g, " ").trim().replace(/^\w/, (c) => c.toUpperCase());

export function mapMetaLead(lead: MetaLead) {
  const answers = (lead.field_data ?? [])
    .map((f) => ({
      key: (f.name ?? "").toLowerCase(),
      value: (f.values ?? []).map((v) => String(v ?? "").trim()).filter(Boolean).join(", ").slice(0, 2000),
    }))
    .filter((f) => f.value);

  const used = new Set<string>();
  const take = (keys: string[]) => {
    for (const key of keys) {
      const hit = answers.find((a) => a.key === key);
      if (!hit) continue;
      used.add(key);
      return hit.value;
    }
    return null;
  };

  const full = take(NAME);
  const firstLast = full ? null : [take(["first_name"]), take(["last_name"])].filter(Boolean).join(" ");
  const phone = take(PHONE);
  const email = take(EMAIL);
  const extra = answers.filter((a) => !used.has(a.key)).slice(0, 20).map((a) => `${label(a.key) || "Answer"}: ${a.value.slice(0, 500)}`);
  const origin = [
    lead.campaign_name ? `campaign ${lead.campaign_name}` : null,
    lead.ad_name ? `ad ${lead.ad_name}` : lead.ad_id ? `ad ${lead.ad_id}` : null,
    lead.form_id ? `form ${lead.form_id}` : null,
  ].filter(Boolean);

  return {
    isTest: answers.some((a) => a.value.startsWith("<test lead:")),
    name: full || firstLast || (phone ? null : (email ?? "Meta lead")),
    phone,
    email,
    notes: joinNotes(extra, origin.length ? `Meta Ads ${origin.join(", ")}` : null),
  };
}

type Outcome = "done" | "held" | "retry";

async function processLead(admin: SupabaseClient, page: LoadedMetaPage, leadgenId: string): Promise<Outcome> {
  const { integration } = page;
  const { data: claimed, error: claimError } = await admin
    .from("meta_pending_leads")
    .update({ locked_at: new Date().toISOString() })
    .eq("leadgen_id", leadgenId)
    .eq("integration_id", integration.id)
    .or(`locked_at.is.null,locked_at.lt.${new Date(Date.now() - LOCK_MS).toISOString()}`)
    .select("leadgen_id");
  if (claimError || !claimed.length) return "retry";

  const finish = async (): Promise<Outcome> => {
    const { error } = await admin.from("meta_pending_leads").delete().eq("leadgen_id", leadgenId);
    return error ? "retry" : "done";
  };
  const release = (message: string) =>
    admin.from("meta_pending_leads").update({ locked_at: null, last_error: message.slice(0, 500) }).eq("leadgen_id", leadgenId);

  try {
    const { data: seen, error: seenError } = await admin
      .from("lead_integration_events")
      .select("id")
      .eq("integration_id", integration.id)
      .eq("external_id", leadgenId)
      .maybeSingle();
    if (seenError) throw seenError;
    if (seen) return await finish();

    const { isTest, ...lead } = mapMetaLead(await fetchLead(leadgenId, decryptSecret(page.access_token)));
    if (isTest) {
      const { error } = await admin
        .from("lead_integration_events")
        .insert({ integration_id: integration.id, project_id: integration.project_id, external_id: leadgenId, is_test: true });
      if (error && error.code !== "23505") throw error;
      return await finish();
    }

    const { error } = await captureIntegrationLead(admin, integration, lead, { externalId: leadgenId });
    if (error) throw error;
    return await finish();
  } catch (e) {
    const message = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? "Unknown error");
    console.error("meta lead:", message);
    await release(message);
    if (!(e instanceof MetaError)) return "retry";
    if (e.isAccess) await admin.from("meta_pages").update({ needs_reconnect: true }).eq("page_id", page.page_id);
    return e.isTransient ? "retry" : "held";
  }
}

export async function processLeads(admin: SupabaseClient, jobs: { page: LoadedMetaPage; leadgenId: string }[]) {
  const outcomes: Outcome[] = [];
  for (let i = 0; i < jobs.length; i += CONCURRENCY) {
    outcomes.push(...(await Promise.all(jobs.slice(i, i + CONCURRENCY).map((j) => processLead(admin, j.page, j.leadgenId)))));
  }
  return outcomes;
}

export async function processPending(admin: SupabaseClient, integrationId: string) {
  const [page] = await loadMetaPages(admin, "integration_id", [integrationId]);
  if (!page) return { done: 0, left: 0 };
  const { data, error } = await admin
    .from("meta_pending_leads")
    .select("leadgen_id")
    .eq("integration_id", integrationId)
    .order("created_at")
    .limit(50);
  if (error) throw error;
  const outcomes = await processLeads(admin, data.map((r) => ({ page, leadgenId: r.leadgen_id as string })));
  const done = outcomes.filter((o) => o === "done").length;
  return { done, left: outcomes.length - done };
}
