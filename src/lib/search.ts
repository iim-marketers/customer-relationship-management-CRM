export const MIN_SEARCH_LENGTH = 1;

export function cleanSearchTerm(q: string | undefined) {
  return (q ?? "").trim().replace(/[%,()*]/g, " ").slice(0, 80);
}

export function searchDigits(term: string) {
  if (/[a-z]/i.test(term)) return "";
  const all = term.replace(/\D/g, "");
  return (/^\s*\+91/.test(term) ? all.slice(2) : all).slice(-10);
}

export function contactSearchFilter(term: string) {
  const digits = searchDigits(term);
  return [`name.ilike.%${term}%`, `email.ilike.%${term}%`, digits ? `phone_key.ilike.%${digits}%` : null]
    .filter(Boolean)
    .join(",");
}

export function callSearchFilter(term: string, leadIds: string[], contactIds: string[]) {
  const digits = searchDigits(term);
  return [
    `contact_name.ilike.%${term}%`,
    digits ? `phone.match.${digits.split("").join("[^0-9]*")}` : null,
    leadIds.length ? `lead_id.in.(${leadIds.join(",")})` : null,
    contactIds.length ? `contact_id.in.(${contactIds.join(",")})` : null,
  ]
    .filter(Boolean)
    .join(",");
}
