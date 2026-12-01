export const MAX_IMPORT_ROWS = 2000;
export const IMPORT_BATCH_SIZE = 200;
export const DEFAULT_FOLLOW_UP_TIME = "10:00";

export type ImportLeadRow = {
  row: number;
  name: string | null;
  phone: string | null;
  email: string | null;
  source: string | null;
  service: string | null;
  branch_id: string | null;
  stage_id: string | null;
  assigned_to: string | null;
  follow_up_at: string | null;
  notes: string | null;
};

export type ImportLeadsResult = {
  created: number;
  repeats: number;
  failed: { row: number; error: string }[];
};

export const IMPORT_FIELDS = [
  { key: "name", label: "Name", aliases: ["name", "full name", "lead name", "customer name", "client name", "patient name", "contact name"] },
  { key: "phone", label: "Phone", aliases: ["phone", "phone number", "mobile", "mobile number", "mobile no", "contact number", "contact no", "whatsapp", "number", "cell"] },
  { key: "email", label: "Email", aliases: ["email", "email address", "e-mail", "mail"] },
  { key: "source", label: "Source", aliases: ["source", "lead source", "channel", "campaign", "platform"] },
  { key: "service", label: "Service", aliases: ["service", "services", "product", "interest", "interested in", "treatment", "course"] },
  { key: "branch", label: "Branch", aliases: ["branch", "location", "centre", "center", "clinic", "city", "outlet"] },
  { key: "stage", label: "Stage", aliases: ["stage", "status", "lead status", "lead stage", "pipeline stage"] },
  { key: "assigned", label: "Assigned to", aliases: ["assigned to", "assigned", "assignee", "owner", "agent", "counsellor", "counselor", "sales person", "salesperson"] },
  { key: "follow_up", label: "Follow-up", aliases: ["follow-up", "follow up", "followup", "follow-up date", "follow up date", "next follow-up", "next follow up", "callback", "call back"] },
  { key: "notes", label: "Notes", aliases: ["notes", "note", "remarks", "remark", "comments", "comment", "enquiry", "inquiry", "message", "requirement", "description"] },
] as const;

export type ImportFieldKey = (typeof IMPORT_FIELDS)[number]["key"];

export const normalizeHeader = (s: string) =>
  s.toLowerCase().replace(/[_\s]+/g, " ").replace(/[^a-z0-9 -]/g, "").trim();

export function autoMap(headers: string[]): Partial<Record<ImportFieldKey, number>> {
  const normalized = headers.map(normalizeHeader);
  const used = new Set<number>();
  const map: Partial<Record<ImportFieldKey, number>> = {};
  for (const field of IMPORT_FIELDS) {
    const aliases: readonly string[] = field.aliases;
    let idx = normalized.findIndex((h, i) => !used.has(i) && aliases.includes(h));
    if (idx === -1) idx = normalized.findIndex((h, i) => !used.has(i) && h !== "" && aliases.some((a) => h.includes(a)));
    if (idx !== -1) {
      map[field.key] = idx;
      used.add(idx);
    }
  }
  return map;
}

export type Cell = string | number | boolean | Date | null | undefined;

export function cellText(v: Cell): string | null {
  if (v == null) return null;
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  return s === "" ? null : s;
}

export function phoneText(v: Cell): string | null {
  const s = cellText(v);
  if (!s) return null;
  if (/^\d+\.0+$/.test(s)) return s.replace(/\.0+$/, "");
  if (/^\d(\.\d+)?e\+?\d+$/i.test(s)) return BigInt(Math.round(Number(s))).toString();
  return s;
}

const pad = (n: number) => String(n).padStart(2, "0");

function wall(y: number, m: number, d: number, hh: number, mm: number): string | undefined {
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || hh > 23 || mm > 59) return undefined;
  return `${y}-${pad(m)}-${pad(d)}T${pad(hh)}:${pad(mm)}`;
}

const [DEFAULT_HH, DEFAULT_MM] = DEFAULT_FOLLOW_UP_TIME.split(":").map(Number);

function fromUtcParts(raw: Date) {
  const dt = new Date(Math.round(raw.getTime() / 60000) * 60000);
  let hh = dt.getUTCHours();
  let mm = dt.getUTCMinutes();
  if (hh === 0 && mm === 0) [hh, mm] = [DEFAULT_HH, DEFAULT_MM];
  return wall(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate(), hh, mm);
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function clock(h?: string, m?: string, ampm?: string): [number, number] | undefined {
  if (h === undefined) return [DEFAULT_HH, DEFAULT_MM];
  let hh = Number(h);
  const mm = Number(m ?? 0);
  const mer = ampm?.toLowerCase();
  if (mer) {
    if (hh < 1 || hh > 12) return undefined;
    if (mer === "pm" && hh !== 12) hh += 12;
    if (mer === "am" && hh === 12) hh = 0;
  }
  return [hh, mm];
}

const TIME = String.raw`(?:[ T,]+(\d{1,2})(?:[:.](\d{2}))?(?::\d{2}(?:\.\d+)?)?\s*(am|pm)?)?`;
const ISO_RE = new RegExp(String.raw`^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})${TIME}$`, "i");
const DMY_RE = new RegExp(String.raw`^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})${TIME}$`, "i");
const DMONY_RE = new RegExp(String.raw`^(\d{1,2})[- ]([a-z]{3})[a-z]*[- ,]+(\d{2}|\d{4})${TIME}$`, "i");

export function parseFollowUp(v: Cell): string | null | undefined {
  if (v == null) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? undefined : fromUtcParts(v);
  const s = String(v).trim();
  if (s === "") return null;

  if (/^\d+(\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (serial < 20000 || serial > 80000) return undefined;
    return fromUtcParts(new Date(Math.round((serial - 25569) * 86400000)));
  }

  const year = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));
  let m = s.match(ISO_RE);
  if (m) {
    const t = clock(m[4], m[5], m[6]);
    return t && wall(Number(m[1]), Number(m[2]), Number(m[3]), ...t);
  }
  m = s.match(DMY_RE);
  if (m) {
    const t = clock(m[4], m[5], m[6]);
    return t && wall(year(m[3]), Number(m[2]), Number(m[1]), ...t);
  }
  m = s.match(DMONY_RE);
  if (m) {
    const month = MONTHS.indexOf(m[2].toLowerCase()) + 1;
    const t = clock(m[4], m[5], m[6]);
    return month > 0 && t ? wall(year(m[3]), month, Number(m[1]), ...t) : undefined;
  }
  return undefined;
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const delim = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : firstLine.includes("\t") && !firstLine.includes(",") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === delim) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export const isBlankRow = (r: Cell[]) => r.every((c) => cellText(c) === null);

export const phoneKey = (phone: string | null) => (phone ?? "").replace(/\D/g, "").slice(-10);

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
