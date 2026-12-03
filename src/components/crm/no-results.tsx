"use client";

import { SearchXIcon } from "lucide-react";
import { useFilterParams } from "@/components/crm/filter-params";
import { EmptyState } from "@/components/crm/panel";
import { Button } from "@/components/ui/button";

export function NoResults({
  noun,
  filterKeys,
  keep = [],
  hint,
  empty,
  className,
}: {
  noun: string;
  filterKeys: string[];
  keep?: string[];
  hint?: React.ReactNode;
  empty?: React.ReactNode;
  className?: string;
}) {
  const { params, navigate } = useFilterParams();
  const q = params.get("q")?.trim() ?? "";
  const filtered = filterKeys.some((k) => params.get(k));

  if (!q && !filtered) return empty ?? null;

  const clearSearch = () => {
    const next = new URLSearchParams(params);
    next.delete("q");
    next.delete("page");
    navigate(next);
  };

  const clearFilters = () => {
    const next = new URLSearchParams();
    [...keep, "q"].forEach((k) => params.get(k) && next.set(k, params.get(k)!));
    navigate(next);
  };

  const title = q ? (
    <>
      No {noun} match <span className="break-all">“{q}”</span>
    </>
  ) : (
    `No ${noun} match these filters`
  );

  const body =
    hint ??
    (q && filtered
      ? "Nothing matches this search with the current filters. Try clearing the filters or a different name, phone or email."
      : q
        ? "Check the spelling, or search by a different name, phone number or email."
        : "Try removing a filter or widening the date range.");

  return (
    <EmptyState
      icon={SearchXIcon}
      title={title}
      className={className}
      action={
        <>
          {q && (
            <Button variant="outline" onClick={clearSearch}>
              Clear search
            </Button>
          )}
          {filtered && (
            <Button variant="outline" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </>
      }
    >
      {body}
    </EmptyState>
  );
}
