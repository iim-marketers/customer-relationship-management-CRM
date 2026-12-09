export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}

export const GENERIC_ERROR = "Something went wrong. Please try again.";
export const NETWORK_ERROR = "Couldn't reach the server. Check your connection and try again.";

type DbError = { code?: string; message?: string; details?: string | null; hint?: string | null };

const CONSTRAINTS: Record<string, string> = {
  leads_stage_id_fkey: "Move the leads out of this stage before deleting it.",
  appointments_check: "An appointment must be linked to a lead or a contact.",
  appointments_duration_minutes_check: "Appointment length must be between 5 and 600 minutes.",
  call_logs_duration_seconds_check: "Call duration can't be negative.",
  projects_name_check: "Project name must be 2 to 80 characters.",
  projects_slug_check: "The project URL can only use lowercase letters, numbers and hyphens (3 to 48 characters).",
  projects_slug_key: "That project URL is already taken. Try another one.",
  projects_brand_color_check: "Brand colour must be a hex code like #1a7f6e.",
  profiles_username_check: "Usernames must be 3 to 30 characters: lowercase letters, numbers, underscores or hyphens.",
  profiles_username_key: "That username is already taken.",
  project_members_one_crm_per_user: "This person already belongs to another CRM.",
  lead_activities_type_check: "That activity type isn't supported.",
};

const RAISED: Record<string, string> = {
  "Not allowed": "You don't have permission to do this.",
  "Not authenticated": "Your session has expired. Sign in again.",
  "Lead not found": "This lead no longer exists. Refresh the page.",
};

const constraintOf = (e: DbError) => e.message?.match(/constraint "([^"]+)"/)?.[1];
const tableOf = (e: DbError) => e.message?.match(/(?:relation|table) "([^"]+)"/)?.[1];

export function isNetworkError(e: unknown) {
  const msg = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as DbError).message) : "";
  return /fetch failed|failed to fetch|network ?error|networkerror|load failed|aborted due to timeout|ECONNRESET|ETIMEDOUT|ENOTFOUND|socket hang up/i.test(msg);
}

export function dbError(error: DbError | null | undefined, context?: Record<string, string>): string {
  if (!error) return GENERIC_ERROR;
  const constraint = constraintOf(error);
  if (constraint && context?.[constraint]) return context[constraint];
  if (constraint && CONSTRAINTS[constraint]) return CONSTRAINTS[constraint];

  switch (error.code) {
    case "P0001":
      return (error.message && RAISED[error.message]) || error.message || GENERIC_ERROR;
    case "23505":
      return context?.unique ?? (/_name_key$|\(project_id, name\)/.test(`${constraint} ${error.details}`) ? "An entry with that name already exists." : "This already exists.");
    case "23503": {
      if (context?.foreign) return context.foreign;
      if (/still referenced/i.test(`${error.message} ${error.details}`)) return "This is still in use elsewhere, so it can't be removed.";
      return "Something this refers to no longer exists. Refresh the page and try again.";
    }
    case "23502": {
      const column = error.message?.match(/column "([^"]+)"/)?.[1];
      return column ? `${column.replace(/_id$/, "").replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())} is required.` : "A required field is missing.";
    }
    case "23514":
      return "Some of the values aren't allowed. Check the form and try again.";
    case "22001":
      return "One of the values is too long.";
    case "22003":
      return "One of the numbers is out of range.";
    case "22P02":
    case "22007":
    case "22008":
      return "Some values are in the wrong format. Check the form and try again.";
    case "42501":
      return "You don't have permission to do this.";
    case "PGRST116":
      return "This record no longer exists. Refresh the page.";
    case "PGRST301":
    case "PGRST303":
      return "Your session has expired. Sign in again.";
    case "57014":
      return "This took too long. Try again with less data.";
  }
  if (/row-level security/i.test(error.message ?? "")) return "You don't have permission to do this.";
  if (isNetworkError(error)) return NETWORK_ERROR;

  console.error("Unhandled database error", { code: error.code, message: error.message, details: error.details, table: tableOf(error) });
  return GENERIC_ERROR;
}

export function storageError(error: { message?: string; statusCode?: string | number } | null | undefined): string {
  const msg = error?.message ?? "";
  if (/exceeded the maximum allowed size|payload too large|entity too large/i.test(msg)) return "That file is too large.";
  if (/mime type|invalid_mime_type|not supported/i.test(msg)) return "That file type isn't supported.";
  if (/row-level security|unauthorized|not authorized|403/i.test(msg)) return "You don't have permission to upload here.";
  if (/already exists|duplicate/i.test(msg)) return "A file with that name already exists. Try again.";
  if (isNetworkError(error)) return NETWORK_ERROR;
  if (error) console.error("Unhandled storage error", error);
  return "Upload failed. Please try again.";
}

export function caughtError(e: unknown): string {
  if (e instanceof UserError) return e.message;
  if (isNetworkError(e)) return NETWORK_ERROR;
  if (e && typeof e === "object" && "code" in e) return dbError(e as DbError);
  console.error(e);
  return GENERIC_ERROR;
}

const AUTH: Record<string, string> = {
  email_exists: "That email already has an account.",
  user_already_exists: "That email already has an account.",
  weak_password: "That password is too weak. Use at least 8 characters with a mix of letters and numbers.",
  same_password: "Your new password must be different from your current one.",
  over_request_rate_limit: "Too many attempts. Wait a minute and try again.",
  over_email_send_rate_limit: "Too many emails sent. Wait a few minutes and try again.",
  email_address_invalid: "That email address isn't valid.",
  user_not_found: "We couldn't find that account.",
  session_expired: "Your session has expired. Sign in again.",
  session_not_found: "Your session has expired. Sign in again.",
  otp_expired: "This link has expired or was already used. Request a new one.",
  bad_code_verifier: "This link was opened in a different browser. Open it in the browser you signed up from.",
  flow_state_expired: "This link has expired. Request a new one.",
  flow_state_not_found: "This link has expired. Request a new one.",
};

export function authError(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return GENERIC_ERROR;
  if (error.code && AUTH[error.code]) return AUTH[error.code];
  if (isNetworkError(error)) return NETWORK_ERROR;
  if (error.message && !/database error|unexpected|internal/i.test(error.message)) return error.message;
  console.error("Unhandled auth error", error);
  return GENERIC_ERROR;
}
