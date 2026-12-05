import { NextResponse, type NextRequest } from "next/server";
import { captureIntegrationLead, loadIntegration } from "@/lib/integrations";
import { joinNotes, safeEqual } from "@/lib/lead-capture";
import { createAdminClient } from "@/lib/supabase/admin";

type Column = { column_id?: string; column_name?: string; string_value?: string };

type GoogleLead = {
  lead_id?: string;
  google_key?: string;
  is_test?: boolean;
  campaign_id?: number | string;
  form_id?: number | string;
  user_column_data?: Column[];
};

const respond = (body: unknown, status: number) => NextResponse.json(body, { status });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return respond({ error: "Lead capture is not configured on this server" }, 503);
  }

  let payload: GoogleLead;
  try {
    payload = (await request.json()) as GoogleLead;
  } catch {
    return respond({ error: "Body must be JSON" }, 400);
  }
  if (!payload || typeof payload !== "object") return respond({ error: "Body must be JSON" }, 400);

  const integration = await loadIntegration(admin, id, "google_ads");
  if (!integration || typeof payload.google_key !== "string" || !safeEqual(payload.google_key, integration.secret)) {
    return respond({ error: "Unknown webhook or wrong key" }, 401);
  }
  if (!integration.is_active) return respond({ error: "This connection is paused" }, 403);

  if (payload.is_test) {
    await admin.from("lead_integration_events").insert({ integration_id: integration.id, project_id: integration.project_id, is_test: true });
    return respond({}, 200);
  }

  const externalId = payload.lead_id ? String(payload.lead_id).slice(0, 200) : null;
  if (externalId) {
    const { data: seen } = await admin
      .from("lead_integration_events")
      .select("id")
      .eq("integration_id", integration.id)
      .eq("external_id", externalId)
      .maybeSingle();
    if (seen) return respond({}, 200);
  }

  const columns = Array.isArray(payload.user_column_data) ? payload.user_column_data : [];
  const value = (...ids: string[]) =>
    columns.find((c) => c.column_id && ids.includes(c.column_id.toUpperCase()) && c.string_value?.trim())?.string_value?.trim().slice(0, 2000) ?? null;

  const firstLast = [value("FIRST_NAME"), value("LAST_NAME")].filter(Boolean).join(" ");
  const name = value("FULL_NAME") ?? (firstLast || null);
  const phone = value("PHONE_NUMBER", "WORK_PHONE");
  const email = value("EMAIL", "WORK_EMAIL");

  const used = new Set(["FULL_NAME", "FIRST_NAME", "LAST_NAME", "PHONE_NUMBER", "WORK_PHONE", "EMAIL", "WORK_EMAIL"]);
  const answers = columns
    .filter((c) => c.string_value?.trim() && !used.has((c.column_id ?? "").toUpperCase()))
    .slice(0, 20)
    .map((c) => `${c.column_name || c.column_id || "Answer"}: ${c.string_value!.trim().slice(0, 500)}`);
  const ids = [payload.campaign_id && `campaign ${payload.campaign_id}`, payload.form_id && `form ${payload.form_id}`].filter(Boolean).join(", ");

  if (!name && !phone) return respond({ error: "Lead has no name or phone number" }, 400);

  const { error } = await captureIntegrationLead(
    admin,
    integration,
    { name, phone, email, notes: joinNotes(answers, ids ? `Google Ads ${ids}` : null) },
    { externalId },
  );
  if (error) {
    console.error("google-ads webhook:", error.message);
    return respond({ error: "Couldn't save the lead" }, 500);
  }
  return respond({}, 200);
}
