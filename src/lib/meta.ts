import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";
import { safeEqual } from "@/lib/lead-capture";

const VERSION = "v27.0";
const GRAPH = `https://graph.facebook.com/${VERSION}`;
const TIMEOUT_MS = 8000;

export const META_SCOPES = [
  "leads_retrieval",
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_metadata",
  "ads_management",
  "business_management",
];
const ESSENTIAL_SCOPES = ["leads_retrieval", "pages_show_list", "pages_manage_metadata"];

export function metaConfig() {
  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  const encryptionKey = process.env.META_TOKEN_ENCRYPTION_KEY?.trim();
  if (!appId || !appSecret || !encryptionKey || encryptionKey.length < 32) return null;
  return { appId, appSecret, encryptionKey, loginConfigId: process.env.META_LOGIN_CONFIG_ID?.trim() || null };
}

function requireConfig() {
  const config = metaConfig();
  if (!config) throw new Error("Meta environment variables are not set");
  return config;
}

const cipherKey = () => createHash("sha256").update(requireConfig().encryptionKey).digest();

export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
}

export function decryptSecret(value: string) {
  const raw = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", cipherKey(), raw.subarray(0, 12), { authTagLength: 16 });
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

export function validSignature(body: Buffer, header: string | null) {
  const expected = createHmac("sha256", requireConfig().appSecret).update(body).digest("hex");
  return Boolean(header) && safeEqual(header!, `sha256=${expected}`);
}

const TRANSIENT_CODES = new Set([1, 2, 4, 17, 32, 341, 613]);

export class MetaError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: number | null,
  ) {
    super(message);
    this.name = "MetaError";
  }
  get isAccess() {
    return this.code === 190 || this.code === 102 || this.code === 10 || (this.code !== null && this.code >= 200 && this.code < 300);
  }
  get isTransient() {
    if (this.isAccess) return false;
    return this.status === 0 || this.status === 429 || this.status >= 500 || (this.code !== null && TRANSIENT_CODES.has(this.code));
  }
}

async function graph<T>(path: string, params: Record<string, string>, init: { method?: "GET" | "POST" | "DELETE"; token?: string } = {}): Promise<T> {
  const { appSecret } = requireConfig();
  const query = new URLSearchParams(params);
  if (init.token) query.set("appsecret_proof", createHmac("sha256", appSecret).update(init.token).digest("hex"));

  let response: Response;
  try {
    response = await fetch(`${GRAPH}/${path}?${query}`, {
      method: init.method ?? "GET",
      headers: init.token ? { Authorization: `Bearer ${init.token}` } : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    throw new MetaError("Couldn't reach Meta", 0, null);
  }
  const body = (await response.json().catch(() => null)) as (T & { error?: { message?: string; code?: number } }) | null;
  if (!response.ok || !body || body.error) {
    throw new MetaError(body?.error?.message ?? `Meta returned ${response.status}`, response.ok ? 502 : response.status, body?.error?.code ?? null);
  }
  return body;
}

export function loginUrl(redirectUri: string, state: string) {
  const { appId, loginConfigId } = requireConfig();
  const query = new URLSearchParams({ client_id: appId, redirect_uri: redirectUri, state, response_type: "code" });
  if (loginConfigId) query.set("config_id", loginConfigId);
  else {
    query.set("scope", META_SCOPES.join(","));
    query.set("auth_type", "rerequest");
  }
  return `https://www.facebook.com/${VERSION}/dialog/oauth?${query}`;
}

export async function exchangeCode(code: string, redirectUri: string) {
  const { appId, appSecret } = requireConfig();
  const app = { client_id: appId, client_secret: appSecret };
  const short = await graph<{ access_token: string }>("oauth/access_token", { ...app, redirect_uri: redirectUri, code });
  const long = await graph<{ access_token: string }>("oauth/access_token", {
    ...app,
    grant_type: "fb_exchange_token",
    fb_exchange_token: short.access_token,
  });
  return long.access_token;
}

export async function missingPermissions(userToken: string) {
  const { data } = await graph<{ data: { permission: string; status: string }[] }>("me/permissions", {}, { token: userToken });
  const granted = new Set(data.filter((p) => p.status === "granted").map((p) => p.permission));
  return ESSENTIAL_SCOPES.filter((s) => !granted.has(s));
}

export type MetaPage = { id: string; name: string; access_token?: string; tasks?: string[] };

export async function listPages(userToken: string) {
  const pages: MetaPage[] = [];
  let after: string | undefined;
  for (let i = 0; i < 10; i++) {
    const result = await graph<{ data: MetaPage[]; paging?: { next?: string; cursors?: { after?: string } } }>(
      "me/accounts",
      { fields: "id,name,access_token,tasks", limit: "100", ...(after ? { after } : {}) },
      { token: userToken },
    );
    pages.push(...result.data);
    after = result.paging?.next ? result.paging.cursors?.after : undefined;
    if (!after) break;
  }
  const missing = (await sharedPageIds(userToken)).filter((id) => !pages.some((p) => p.id === id));
  const found = await Promise.all(missing.map((id) => loadPage(id, userToken)));
  return [...pages, ...found.filter((p) => p !== null)];
}

async function sharedPageIds(userToken: string) {
  const { appId, appSecret } = requireConfig();
  try {
    const { data } = await graph<{ data: { granular_scopes?: { scope: string; target_ids?: string[] }[] } }>(
      "debug_token",
      { input_token: userToken },
      { token: `${appId}|${appSecret}` },
    );
    const ids = (data.granular_scopes ?? []).filter((s) => s.scope === "pages_show_list").flatMap((s) => s.target_ids ?? []);
    return [...new Set(ids)].slice(0, 50);
  } catch (e) {
    console.error("sharedPageIds:", e instanceof Error ? e.message : e);
    return [];
  }
}

async function loadPage(id: string, userToken: string) {
  try {
    return await graph<MetaPage>(id, { fields: "id,name,access_token" }, { token: userToken });
  } catch (e) {
    console.error("loadPage:", e instanceof Error ? e.message : e);
    return null;
  }
}

export const canReceiveLeads = (page: MetaPage) => Boolean(page.access_token) && (!page.tasks || page.tasks.includes("ADVERTISE"));

export const subscribePage = (pageId: string, pageToken: string) =>
  graph(`${pageId}/subscribed_apps`, { subscribed_fields: "leadgen" }, { method: "POST", token: pageToken });

export const unsubscribePage = (pageId: string, pageToken: string) =>
  graph(`${pageId}/subscribed_apps`, {}, { method: "DELETE", token: pageToken });

export type MetaLead = {
  id: string;
  form_id?: string;
  ad_id?: string;
  ad_name?: string;
  campaign_name?: string;
  field_data?: { name?: string; values?: unknown[] }[];
};

const BASIC_FIELDS = "id,created_time,ad_id,form_id,field_data";

export async function fetchLead(leadgenId: string, pageToken: string): Promise<MetaLead> {
  try {
    return await graph<MetaLead>(leadgenId, { fields: `${BASIC_FIELDS},ad_name,campaign_name` }, { token: pageToken });
  } catch (e) {
    if (!(e instanceof MetaError) || e.isTransient || e.code === 190) throw e;
    return graph<MetaLead>(leadgenId, { fields: BASIC_FIELDS }, { token: pageToken });
  }
}
