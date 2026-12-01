"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useNavTransition } from "@/components/crm/nav-transition";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

const SCREEN_FILL = "h-[calc(100svh-12.5rem)] min-h-96";
const PAGE_BOTTOM_GAP = 40;
const INITIAL_COUNT = 8;
const MIN_COUNT = 2;

function useFitCount<T extends HTMLElement>(bound: "viewport" | "parent") {
  const ref = useRef<T>(null);
  const [count, setCount] = useState(INITIAL_COUNT);

  useLayoutEffect(() => {
    const first = ref.current;
    if (!first) return;
    const measure = () => {
      const a = first.getBoundingClientRect();
      const next = first.nextElementSibling;
      const pitch = next ? next.getBoundingClientRect().top - a.top : a.height;
      if (pitch <= 0) return;
      let bottom = window.innerHeight - PAGE_BOTTOM_GAP;
      if (bound === "parent" && first.parentElement) {
        const parent = first.parentElement;
        const style = getComputedStyle(parent);
        bottom = parent.getBoundingClientRect().bottom - parseFloat(style.paddingBottom) - parseFloat(style.borderBottomWidth);
      }
      const gap = pitch - a.height;
      setCount(Math.max(MIN_COUNT, Math.floor((bottom - a.top + gap) / pitch)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [bound]);

  return [ref, count] as const;
}

export function LeadsBody({ view, children }: { view: "list" | "kanban"; children: React.ReactNode }) {
  const [pending] = useNavTransition();
  if (!pending || view === "list") return children;
  return <KanbanSkeleton />;
}

const NAME_WIDTHS = ["w-24", "w-32", "w-28", "w-20", "w-36", "w-24", "w-28", "w-32"];

export function SkeletonRows() {
  const [ref, count] = useFitCount<HTMLTableRowElement>("viewport");
  return Array.from({ length: count }).map((_, i) => (
    <TableRow key={i} ref={i === 0 ? ref : undefined} aria-hidden className="hover:bg-transparent">
      <TableCell className="py-2.5 pl-4">
        <Skeleton className={`h-3.5 ${NAME_WIDTHS[i % NAME_WIDTHS.length]}`} />
        <Skeleton className="mt-1.5 h-3 w-20" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-24 rounded-md" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-4 w-16 rounded-md" />
      </TableCell>
      <TableCell className="hidden xl:table-cell">
        <Skeleton className="h-3.5 w-20" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-3.5 w-20" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-20 rounded-md" />
      </TableCell>
      <TableCell>
        <Skeleton className="ml-auto h-3.5 w-20" />
      </TableCell>
      <TableCell className="pr-3">
        <Skeleton className="ml-auto size-5 rounded-md" />
      </TableCell>
    </TableRow>
  ));
}

export function TableSkeleton() {
  const [ref, count] = useFitCount<HTMLDivElement>("viewport");
  return (
    <div aria-busy="true" aria-label="Loading leads" className="overflow-hidden rounded-lg border bg-card shadow-xs">
      <div className="flex h-9 items-center gap-6 border-b bg-muted/50 px-4">
        {[16, 14, 12, 12, 14, 14].map((w, i) => (
          <Skeleton key={i} className="h-3" style={{ width: `${w * 4}px` }} />
        ))}
        <Skeleton className="ml-auto h-3 w-14" />
      </div>
      <div>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} ref={i === 0 ? ref : undefined} className="flex h-14 items-center gap-6 border-b px-4 last:border-b-0">
            <div className="w-36 shrink-0 space-y-1.5">
              <Skeleton className={`h-3.5 ${NAME_WIDTHS[i % NAME_WIDTHS.length]}`} />
              <Skeleton className="h-3 w-20" />
            </div>
            <Skeleton className="h-5 w-24 shrink-0 rounded-md" />
            <Skeleton className="h-4 w-16 shrink-0 rounded-md" />
            <Skeleton className="hidden h-3.5 w-20 shrink-0 xl:block" />
            <Skeleton className="h-3.5 w-20 shrink-0" />
            <Skeleton className="h-5 w-20 shrink-0 rounded-md" />
            <Skeleton className="ml-auto h-3.5 w-20 shrink-0" />
            <Skeleton className="size-5 shrink-0 rounded-md" />
          </div>
        ))}
      </div>
    </div>
  );
}

function KanbanSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading leads" className="flex gap-3 overflow-hidden">
      {Array.from({ length: 4 }).map((_, i) => (
        <KanbanSkeletonColumn key={i} />
      ))}
    </div>
  );
}

function KanbanSkeletonColumn() {
  const [ref, count] = useFitCount<HTMLDivElement>("parent");
  return (
    <div className={cn("w-[85vw] max-w-72 shrink-0 rounded-lg border bg-muted/40 p-2 sm:w-72", SCREEN_FILL)}>
      <Skeleton className="mx-1 mt-1 mb-3 h-4 w-28" />
      <div className="flex h-[calc(100%-2rem)] flex-col gap-2">
        {Array.from({ length: count }).map((_, j) => (
          <Skeleton key={j} ref={j === 0 ? ref : undefined} className="h-32 shrink-0 rounded-md bg-card" />
        ))}
      </div>
    </div>
  );
}
