export const MIN_SEARCH_LENGTH = 3;

export function cleanSearchTerm(q: string | undefined) {
  return (q ?? "").trim().replace(/[%,()*]/g, " ").slice(0, 80);
}

export function contactSearchFilter(term: string) {
  const digits = term.replace(/\D/g, "");
  return [`name.ilike.%${term}%`, `email.ilike.%${term}%`, digits.length >= 4 ? `phone_key.ilike.%${digits.slice(-10)}%` : null]
    .filter(Boolean)
    .join(",");
}
