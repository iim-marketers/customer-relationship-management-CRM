export const MIN_SEARCH_LENGTH = 1;

export function cleanSearchTerm(q: string | undefined) {
  return (q ?? "").trim().replace(/[%,()*]/g, " ").slice(0, 80);
}

export function contactSearchFilter(term: string) {
  const all = term.replace(/\D/g, "");
  const digits = /^\s*\+91/.test(term) ? all.slice(2) : all;
  const phoneLike = digits.length > 0 && !/[a-z]/i.test(term);
  return [`name.ilike.%${term}%`, `email.ilike.%${term}%`, phoneLike ? `phone_key.ilike.%${digits.slice(-10)}%` : null]
    .filter(Boolean)
    .join(",");
}
