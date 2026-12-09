"use client";

import { Loader2Icon, SearchIcon, XIcon } from "lucide-react";
import { useLiveSearch } from "@/components/crm/filter-bar";
import { useFilterParams } from "@/components/crm/filter-params";
import { useNavTransition } from "@/components/crm/nav-transition";
import { cn } from "@/lib/utils";

export function SearchBox({ placeholder }: { placeholder: string }) {
  const { inputRef, current, searching, apply, schedule, clear } = useLiveSearch();
  const [pending] = useNavTransition();
  const busy = searching || pending;

  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        apply(new FormData(e.currentTarget).get("q")?.toString() ?? "");
      }}
      className="flex h-12 items-center gap-2 rounded-xl border bg-card px-4 shadow-xs transition-[border-color,box-shadow] focus-within:border-info focus-within:ring-3 focus-within:ring-info/15"
    >
      {busy ? (
        <Loader2Icon className="size-5 shrink-0 animate-spin text-muted-foreground" />
      ) : (
        <SearchIcon className="size-5 shrink-0 text-muted-foreground" />
      )}
      <input
        ref={inputRef}
        name="q"
        type="search"
        autoFocus
        autoComplete="off"
        spellCheck={false}
        defaultValue={current}
        onChange={(e) => schedule(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && e.currentTarget.value) {
            e.preventDefault();
            clear();
          }
        }}
        placeholder={placeholder}
        aria-label="Search"
        className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      {current && (
        <button
          type="button"
          onClick={clear}
          className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Clear search"
        >
          <XIcon className="size-4" />
        </button>
      )}
    </form>
  );
}

export function ResultTabs({ tabs }: { tabs: { value: string; label: string; count: number }[] }) {
  const { params, navigate } = useFilterParams();
  const active = params.get("type") ?? "all";

  const select = (value: string) => {
    if (value === active) return;
    const next = new URLSearchParams(params);
    if (value === "all") next.delete("type");
    else next.set("type", value);
    navigate(next);
  };

  return (
    <div role="tablist" aria-label="Result types" className="-mx-1 flex gap-1 overflow-x-auto border-b px-1 [scrollbar-width:none]">
      {tabs.map((t) => {
        const selected = t.value === active;
        return (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => select(t.value)}
            className={cn(
              "relative flex shrink-0 items-center gap-2 px-3 pt-1.5 pb-2.5 text-sm font-medium whitespace-nowrap transition-colors",
              "after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:transition-colors",
              selected ? "text-foreground after:bg-primary" : "text-muted-foreground after:bg-transparent hover:text-foreground",
            )}
          >
            {t.label}
            <span
              className={cn(
                "min-w-5 rounded-full px-1.5 py-px text-center text-[11px] font-semibold tabular-nums",
                selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
              )}
            >
              {t.count > 999 ? "999+" : t.count}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ResultsBody({ children }: { children: React.ReactNode }) {
  const [pending] = useNavTransition();
  return (
    <div aria-busy={pending} className={cn("transition-opacity duration-200", pending && "pointer-events-none opacity-55")}>
      {children}
    </div>
  );
}
