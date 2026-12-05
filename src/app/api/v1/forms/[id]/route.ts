import { NextResponse, type NextRequest } from "next/server";
import { dbError } from "@/lib/errors";
import { captureIntegrationLead, DEFAULT_FORM_SUCCESS, loadIntegration, recentSubmissions } from "@/lib/integrations";
import { domainAllowed, extractContact, extraFields, hostOf, ipHash, joinNotes, readBody, safeEqual } from "@/lib/lead-capture";
import { createAdminClient } from "@/lib/supabase/admin";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-form-key",
  "Access-Control-Max-Age": "86400",
};

const RATE_LIMIT = 5;
const RATE_WINDOW_MINUTES = 10;

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS });
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function htmlPage(message: string, status: number) {
  const body = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Form</title>
<style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0;padding:16px;background:#f7f7f8;color:#18181b}main{max-width:420px;text-align:center}a{color:inherit}</style></head>
<body><main><p>${escapeHtml(message)}</p><p><a href="javascript:history.back()">Go back</a></p></main></body></html>`;
  return new NextResponse(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const contentType = request.headers.get("content-type") ?? "";
  const wantsHtml = (request.headers.get("accept") ?? "").includes("text/html") && !contentType.includes("json");

  const fail = (message: string, status: number) =>
    wantsHtml ? htmlPage(message, status) : NextResponse.json({ ok: false, error: message }, { status, headers: CORS });

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return fail("Lead capture is not configured on this server.", 503);
  }

  const form = await loadIntegration(admin, id, "website_form");
  if (!form) return fail("This form doesn't exist.", 404);
  if (!form.is_active) return fail("This form is not accepting submissions right now.", 403);

  const selfHost = hostOf(`http://${request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? ""}`);
  const refererHost = hostOf(request.headers.get("referer"));
  const callerHost = hostOf(request.headers.get("origin")) ?? refererHost;
  const formKey = request.headers.get("x-form-key");
  const trusted = Boolean(formKey && safeEqual(formKey, form.secret));
  if (formKey && !trusted) return fail("Wrong form key.", 401);
  if (!trusted && form.allowed_domains.length > 0) {
    const ok = callerHost && (callerHost === selfHost || domainAllowed(callerHost, form.allowed_domains));
    if (!ok) return fail("This form can't be submitted from this website.", 403);
  }

  const body = await readBody(request);
  if (!body) return fail("Couldn't read the form. Please try again.", 400);

  const thanks = () => {
    const message = form.success_message || DEFAULT_FORM_SUCCESS;
    if (!wantsHtml) return NextResponse.json({ ok: true, message }, { status: 201, headers: CORS });
    const target = form.redirect_url ?? new URL(`/f/${form.public_id}/thanks`, request.nextUrl.origin).toString();
    return NextResponse.redirect(target, 303);
  };

  if (typeof body._gotcha === "string" && body._gotcha.trim()) return thanks();

  const hash = trusted ? null : ipHash(request, form.id);
  if (hash && (await recentSubmissions(admin, form.id, hash, RATE_WINDOW_MINUTES)) >= RATE_LIMIT) {
    return fail("Too many submissions. Please try again in a few minutes.", 429);
  }

  const { name, phone, email, notes } = extractContact(body);
  if (!name && !phone) return fail("Please enter your name or phone number.", 400);
  if (phone && phone.replace(/\D/g, "").length < 7) return fail("Please enter a valid phone number.", 400);

  const page = refererHost && refererHost !== selfHost ? `Submitted from: ${request.headers.get("referer")?.slice(0, 300)}` : null;
  const { error } = await captureIntegrationLead(
    admin,
    form,
    { name, phone, email, notes: joinNotes(notes, extraFields(body), page) },
    { ipHash: hash },
  );
  if (error) return fail(error.code === "P0001" ? dbError(error) : "Couldn't save your details. Please try again.", error.code === "P0001" ? 400 : 500);

  return thanks();
}
