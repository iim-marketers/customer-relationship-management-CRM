import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/lead-capture";
import { metaConfig, validSignature } from "@/lib/meta";
import { loadMetaPages, processLeads } from "@/lib/meta-leads";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;

type Payload = {
  object?: string;
  entry?: { id?: string | number; changes?: { field?: string; value?: { leadgen_id?: string | number; page_id?: string | number } }[] }[];
};

const respond = (body: unknown, status: number) => NextResponse.json(body, { status });
const NUMERIC = /^\d{1,40}$/;

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const expected = process.env.META_WEBHOOK_VERIFY_TOKEN?.trim();
  if (!expected) return respond({ error: "Meta webhook is not configured on this server" }, 503);
  if (query.get("hub.mode") !== "subscribe" || !safeEqual(query.get("hub.verify_token") ?? "", expected)) {
    return respond({ error: "Wrong verify token" }, 403);
  }
  return new NextResponse(query.get("hub.challenge") ?? "", { headers: { "content-type": "text/plain" } });
}

export async function POST(request: NextRequest) {
  if (!metaConfig()) return respond({ error: "Meta webhook is not configured on this server" }, 503);

  const raw = Buffer.from(await request.arrayBuffer());
  if (!validSignature(raw, request.headers.get("x-hub-signature-256"))) return respond({ error: "Invalid signature" }, 401);

  let payload: Payload;
  try {
    payload = JSON.parse(raw.toString("utf8")) as Payload;
  } catch {
    return respond({ error: "Body must be JSON" }, 400);
  }
  if (payload?.object !== "page") return respond({}, 200);

  const leads = new Map<string, string>();
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const leadgenId = String(change.value?.leadgen_id ?? "");
      const pageId = String(change.value?.page_id ?? entry.id ?? "");
      if (change.field === "leadgen" && NUMERIC.test(leadgenId) && NUMERIC.test(pageId)) leads.set(leadgenId, pageId);
    }
  }
  if (!leads.size) return respond({}, 200);

  try {
    const admin = createAdminClient();
    const pages = await loadMetaPages(admin, "page_id", [...new Set(leads.values())]);
    const jobs = [...leads].flatMap(([leadgenId, pageId]) => {
      const page = pages.find((p) => p.page_id === pageId);
      return page?.integration.is_active ? [{ page, leadgenId }] : [];
    });
    if (!jobs.length) return respond({}, 200);

    const { error } = await admin.from("meta_pending_leads").upsert(
      jobs.map((j) => ({ leadgen_id: j.leadgenId, integration_id: j.page.integration.id })),
      { onConflict: "leadgen_id", ignoreDuplicates: true },
    );
    if (error) throw error;

    const outcomes = await processLeads(admin, jobs);
    return outcomes.includes("retry") ? respond({ error: "Some leads need a retry" }, 503) : respond({}, 200);
  } catch (e) {
    console.error("meta webhook:", (e as { message?: string })?.message ?? e);
    return respond({ error: "Couldn't process the leads" }, 500);
  }
}
