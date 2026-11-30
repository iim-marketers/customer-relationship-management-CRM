export type SortDir = "asc" | "desc";
export type SortState = { key: string; dir: SortDir };

export function parseSort<K extends string>(
  sp: { sort?: string; dir?: string },
  keys: readonly K[],
  fallback: { key: K; dir: SortDir },
): { key: K; dir: SortDir; ascending: boolean } {
  const key = (keys as readonly string[]).includes(sp.sort ?? "") ? (sp.sort as K) : fallback.key;
  const dir: SortDir = sp.sort === key && (sp.dir === "asc" || sp.dir === "desc") ? sp.dir : key === fallback.key ? fallback.dir : "asc";
  return { key, dir, ascending: dir === "asc" };
}

export function nextSort(current: SortState | null, key: string, firstDir: SortDir): SortState | null {
  if (current?.key !== key) return { key, dir: firstDir };
  if (current.dir === firstDir) return { key, dir: firstDir === "asc" ? "desc" : "asc" };
  return null;
}

export function compareValues(a: unknown, b: unknown): number {
  const empty = (v: unknown) => v === null || v === undefined || v === "";
  if (empty(a) && empty(b)) return 0;
  if (empty(a)) return 1;
  if (empty(b)) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(b) - Number(a);
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export function sortHref(
  pathname: string,
  searchParams: Record<string, string | undefined>,
  next: SortState | null,
) {
  const params = new URLSearchParams();
  Object.entries(searchParams).forEach(([k, v]) => v && !["sort", "dir", "page"].includes(k) && params.set(k, v));
  if (next) {
    params.set("sort", next.key);
    params.set("dir", next.dir);
  }
  return `${pathname}${params.size ? `?${params}` : ""}`;
}
