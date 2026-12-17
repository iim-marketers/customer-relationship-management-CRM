"use client";

import { useFitCount } from "@/components/crm/use-fit-count";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableRow } from "@/components/ui/table";

const NAME_WIDTHS = ["w-24", "w-32", "w-28", "w-20", "w-36", "w-24", "w-28", "w-32"];

export function SkeletonRows({ selectable = false }: { selectable?: boolean }) {
  const [ref, count, height] = useFitCount<HTMLTableRowElement>("viewport");
  return Array.from({ length: count }).map((_, i) => (
    <TableRow key={i} ref={i === 0 ? ref : undefined} aria-hidden className="hover:bg-transparent" style={{ height }}>
      {selectable && (
        <TableCell className="w-10 pr-0 pl-4">
          <Skeleton className="size-4 rounded-[4px]" />
        </TableCell>
      )}
      <TableCell className={selectable ? "py-2.5 pl-3" : "py-2.5 pl-4"}>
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
  const [ref, count, height] = useFitCount<HTMLDivElement>("viewport");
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
          <div key={i} ref={i === 0 ? ref : undefined} className="flex h-14 items-center gap-6 border-b px-4 last:border-b-0" style={{ height }}>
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
