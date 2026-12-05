import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

export type Body = Record<string, unknown>;

const lowerKeys = (body: Body) => Object.fromEntries(Object.entries(body).map(([k, v]) => [k.toLowerCase(), v]));

const asText = (v: unknown) => {
  if (v === undefined || v === null || (typeof v === "object" && !Array.isArray(v))) return null;
  const s = (Array.isArray(v) ? v[0] : v)?.toString().trim();
  return s ? s.slice(0, 2000) : null;
};

export function pick(body: Body, ...keys: string[]) {
  const lower = lowerKeys(body);
  for (const k of keys) {
    const s = asText(lower[k.toLowerCase()]);
    if (s) return s;
  }
  return null;
}

export async function readBody(request: NextRequest): Promise<Body | null> {
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) {
      const data = await request.json();
      return data && typeof data === "object" && !Array.isArray(data) ? (data as Body) : null;
    }
    if (type.includes("application/x-www-form-urlencoded") || type.includes("multipart/form-data")) {
      const fd = await request.formData();
      const out: Body = {};
      for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
      return out;
    }
    const text = await request.text();
    if (!text) return {};
    try {
      const data = JSON.parse(text);
      return data && typeof data === "object" && !Array.isArray(data) ? (data as Body) : null;
    } catch {
      return Object.fromEntries(new URLSearchParams(text));
    }
  } catch {
    return null;
  }
}

const NAME_KEYS = ["name", "full_name", "fullname", "your-name", "your_name"];
const FIRST_KEYS = ["first_name", "firstname", "fname"];
const LAST_KEYS = ["last_name", "lastname", "lname"];
const PHONE_KEYS = ["phone", "phone_number", "phonenumber", "mobile", "mobile_number", "contact", "whatsapp", "tel", "your-phone", "your-tel"];
const EMAIL_KEYS = ["email", "email_address", "your-email", "your_email"];
const NOTES_KEYS = ["notes", "message", "comments", "enquiry", "your-message", "description"];

export function extractContact(body: Body) {
  const firstLast = [pick(body, ...FIRST_KEYS), pick(body, ...LAST_KEYS)].filter(Boolean).join(" ");
  return {
    name: pick(body, ...NAME_KEYS) ?? (firstLast || null),
    phone: pick(body, ...PHONE_KEYS),
    email: pick(body, ...EMAIL_KEYS),
    notes: pick(body, ...NOTES_KEYS),
  };
}

const KNOWN = new Set([...NAME_KEYS, ...FIRST_KEYS, ...LAST_KEYS, ...PHONE_KEYS, ...EMAIL_KEYS, ...NOTES_KEYS]);

const labelOf = (key: string) =>
  key
    .replace(/^your[-_]/i, "")
    .replace(/^utm[-_]/i, "UTM ")
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

export function extraFields(body: Body, skip: string[] = []) {
  const skipSet = new Set(skip.map((k) => k.toLowerCase()));
  const lines: string[] = [];
  for (const [key, value] of Object.entries(body)) {
    const k = key.toLowerCase();
    if (KNOWN.has(k) || skipSet.has(k) || k.startsWith("_") || k.startsWith("g-recaptcha") || k === "cf-turnstile-response") continue;
    const text = asText(value);
    if (text) lines.push(`${labelOf(key)}: ${text.slice(0, 500)}`);
    if (lines.length >= 20) break;
  }
  return lines;
}

export function joinNotes(...parts: (string | null | undefined | string[])[]) {
  const text = parts
    .flat()
    .filter((p): p is string => Boolean(p && p.trim()))
    .join("\n");
  return text ? text.slice(0, 4000) : null;
}

export function clientIp(request: NextRequest) {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

export function ipHash(request: NextRequest, salt: string) {
  return createHash("sha256").update(`${salt}:${clientIp(request)}`).digest("hex").slice(0, 32);
}

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function hostOf(value: string | null) {
  if (!value) return null;
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return null;
  }
}

export function normalizeDomain(input: string) {
  const raw = input.trim().toLowerCase();
  if (!raw) return null;
  const host = hostOf(/^[a-z]+:\/\//.test(raw) ? raw : `https://${raw}`);
  if (!host || !/^[a-z0-9.-]+$/.test(host) || (!host.includes(".") && host !== "localhost")) return null;
  return host.replace(/^www\./, "");
}

export function domainAllowed(host: string, allowed: string[]) {
  const h = host.replace(/^www\./, "");
  return allowed.some((d) => h === d || h.endsWith(`.${d}`));
}
