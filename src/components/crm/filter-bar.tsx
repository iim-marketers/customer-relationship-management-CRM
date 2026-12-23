"use client";

import { ChevronDownIcon, FilterIcon, Loader2Icon, SearchIcon, XIcon } from "lucide-react";
import { useEffect, useOptimistic, useRef } from "react";
import { useFilterParams } from "@/components/crm/filter-params";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MIN_SEARCH_LENGTH } from "@/lib/search";
import { cn } from "@/lib/utils";

export type FilterDef = {
  key: string;
  label: string;
  allLabel: string;
  options: { value: string; label: string }[];
};

function useFilters(filters: FilterDef[], keep: string[]) {
  const { params, navigate: go, pathname, router } = useFilterParams();
  const [pending, setPending] = useOptimistic(false);

  const navigate = (next: URLSearchParams) => go(next, () => setPending(true));

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value === "all") next.delete(key);
    else next.set(key, value);
    next.delete("page");
    navigate(next);
  };

  const reset = () => {
    const next = new URLSearchParams();
    keep.forEach((k) => params.get(k) && next.set(k, params.get(k)!));
    navigate(next);
  };

  const facets = filters.flatMap((f) => {
    const v = params.get(f.key);
    if (!v) return [];
    return [{ key: f.key, value: v, label: f.label, valueLabel: f.options.find((o) => o.value === v)?.label ?? v }];
  });

  return { router, pathname, params, pending, set, reset, facets };
}

export function useLiveSearch() {
  const { params, navigate } = useFilterParams();
  const [searching, setSearching] = useOptimistic(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const current = params.get("q") ?? "";

  useEffect(() => {
    const input = inputRef.current;
    if (input && document.activeElement !== input) input.value = current;
  }, [current]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (raw: string) => {
    clearTimeout(timer.current);
    const term = raw.trim();
    const nextQ = term.length >= MIN_SEARCH_LENGTH ? term : "";
    if (nextQ === current) return;
    const next = new URLSearchParams(params);
    if (nextQ) next.set("q", nextQ);
    else next.delete("q");
    next.delete("page");
    navigate(next, () => setSearching(true));
  };

  const schedule = (raw: string) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply(raw), 250);
  };

  const clear = () => {
    const input = inputRef.current;
    if (input) {
      input.value = "";
      input.focus();
    }
    apply("");
  };

  return { inputRef, current, searching, apply, schedule, clear };
}

export function FilterBar({
  filters,
  className,
  keep = [],
  live = false,
  placeholder = "Search…",
}: {
  filters: FilterDef[];
  className?: string;
  keep?: string[];
  live?: boolean;
  placeholder?: string;
}) {
  const state = useFilters(filters, keep);
  const { router, pathname, pending, facets } = state;
  const search = useLiveSearch();
  const base = pathname.split("/").slice(0, 3).join("/");

  return (
    <Popover>
      <PopoverAnchor asChild>
        <div
          className={cn(
            "flex min-h-9 w-full items-stretch rounded-md border bg-card transition-colors focus-within:border-info",
            className,
          )}
        >
          <form
            className="flex min-w-0 flex-1 items-center gap-1 py-1 pr-1 pl-2.5"
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new FormData(e.currentTarget).get("q")?.toString().trim() ?? "";
              if (live) search.apply(q);
              else if (q) router.push(`${base}/search?q=${encodeURIComponent(q)}`);
            }}
          >
            {search.searching || pending ? (
              <Loader2Icon className="size-4 shrink-0 animate-spin text-muted-foreground" />
            ) : (
              <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
            )}
            <input
              ref={live ? search.inputRef : undefined}
              name="q"
              type="search"
              autoComplete="off"
              defaultValue={live ? search.current : undefined}
              onChange={live ? (e) => search.schedule(e.target.value) : undefined}
              placeholder={placeholder}
              aria-label="Search"
              className="h-7 min-w-24 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {live && search.current && (
              <button
                type="button"
                onClick={search.clear}
                className="grid size-6 shrink-0 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Clear search"
              >
                <XIcon className="size-3.5" />
              </button>
            )}
          </form>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-1.5 border-l px-2.5 text-muted-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted"
              aria-label="Filters"
            >
              {facets.length > 0 && (
                <span className="grid size-4.5 place-items-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground tabular-nums">
                  {facets.length}
                </span>
              )}
              <ChevronDownIcon className="size-4" />
            </button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) gap-0 p-0">
        <FilterPanel filters={filters} state={state} />
      </PopoverContent>
    </Popover>
  );
}

function FilterPanel({ filters, state }: { filters: FilterDef[]; state: ReturnType<typeof useFilters> }) {
  const { set, reset, facets, params } = state;
  return (
    <>
      <div className="flex items-center justify-between border-b px-4 py-2.5">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <FilterIcon className="size-4 text-primary" /> Filters
        </span>
        {facets.length > 0 && (
          <button type="button" onClick={reset} className="text-xs font-medium text-info hover:underline">
            Clear all
          </button>
        )}
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        {filters.map((f) => (
          <label key={f.key} className="flex min-w-0 flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">{f.label}</span>
            <Select value={params.get(f.key) ?? "all"} onValueChange={(v) => set(f.key, v)}>
              <SelectTrigger className="h-8 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{f.allLabel}</SelectItem>
                {f.options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        ))}
      </div>
    </>
  );
}

export function FilterButton({ filters, keep = [], className }: { filters: FilterDef[]; keep?: string[]; className?: string }) {
  const state = useFilters(filters, keep);
  const { pending, facets } = state;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-9 items-center gap-2 rounded-md border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted aria-expanded:bg-muted",
            className,
          )}
        >
          {pending ? <Loader2Icon className="size-4 animate-spin text-muted-foreground" /> : <FilterIcon className="size-4 text-muted-foreground" />}
          Filters
          {facets.length > 0 && (
            <span className="grid size-4.5 place-items-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground tabular-nums">
              {facets.length}
            </span>
          )}
          <ChevronDownIcon className="size-4 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(32rem,calc(100vw-2rem))] gap-0 p-0">
        <FilterPanel filters={filters} state={state} />
      </PopoverContent>
    </Popover>
  );
}

export function ActiveFilters({
  filters,
  keep = [],
  hide = [],
  className,
}: {
  filters: FilterDef[];
  keep?: string[];
  hide?: string[];
  className?: string;
}) {
  const { pending, set, reset, facets } = useFilters(filters, keep);
  const shown = facets.filter((f) => !hide.includes(f.key) && !hide.includes(`${f.key}:${f.value}`));
  if (shown.length === 0) return null;

  return (
    <div className={cn("flex shrink-0 items-center gap-2", pending && "opacity-70", className)}>
      {shown.map((f) => (
        <span
          key={f.key}
          className="flex h-7 max-w-64 shrink-0 items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 pr-1 pl-2.5 text-xs shadow-xs"
        >
          <FilterIcon className="size-3 shrink-0 text-primary" />
          <span className="truncate">
            <span className="text-muted-foreground">{f.label}:</span> <span className="font-medium">{f.valueLabel}</span>
          </span>
          <button
            type="button"
            onClick={() => set(f.key, "all")}
            className="grid size-5 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-primary/10 hover:text-foreground"
            aria-label={`Remove ${f.label} filter`}
          >
            <XIcon className="size-3" />
          </button>
        </span>
      ))}
      {facets.length > 1 && (
        <button type="button" onClick={reset} className="shrink-0 px-1 text-xs font-medium text-info hover:underline">
          Clear all
        </button>
      )}
    </div>
  );
}
