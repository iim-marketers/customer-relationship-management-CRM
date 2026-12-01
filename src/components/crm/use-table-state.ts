"use client";

import { useMemo, useState } from "react";
import { compareValues, type SortState } from "@/lib/sorting";

export function useTableState<T>(
  rows: T[],
  {
    sorters,
    defaultSort = null,
    pageSize = 10,
  }: {
    sorters: Record<string, (row: T) => unknown>;
    defaultSort?: SortState | null;
    pageSize?: number;
  },
) {
  const [chosen, setChosen] = useState<SortState | null | undefined>(undefined);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(pageSize);
  const sort = chosen === undefined || chosen === null ? defaultSort : chosen;

  const sorted = useMemo(() => {
    const get = sort ? sorters[sort.key] : undefined;
    if (!sort || !get) return rows;
    return rows
      .map((row, i) => ({ row, i, v: get(row) }))
      .sort((a, b) => {
        const emptyA = a.v === null || a.v === undefined || a.v === "";
        const emptyB = b.v === null || b.v === undefined || b.v === "";
        const c = compareValues(a.v, b.v);
        if (emptyA || emptyB || c === 0) return c || a.i - b.i;
        return sort.dir === "asc" ? c : -c;
      })
      .map((x) => x.row);
  }, [rows, sort, sorters]);

  const pages = Math.max(1, Math.ceil(sorted.length / size));
  const current = Math.min(page, pages);
  const offset = (current - 1) * size;

  return {
    rows: sorted.slice(offset, offset + size),
    offset,
    sort,
    onSort: (next: SortState | null) => {
      setChosen(next);
      setPage(1);
    },
    pagination: {
      page: current,
      size,
      total: sorted.length,
      onPageChange: setPage,
      onSizeChange: (s: number) => {
        setSize(s);
        setPage(1);
      },
    },
  };
}
