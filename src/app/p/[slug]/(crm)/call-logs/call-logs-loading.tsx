"use client";

import { useNavTransition } from "@/components/crm/nav-transition";
import { useFitCount } from "@/components/crm/use-fit-count";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const NAME_WIDTHS = ["w-28", "w-24", "w-32", "w-20", "w-28", "w-36", "w-24", "w-32"];
const AGENT_WIDTHS = ["w-24", "w-20", "w-28", "w-16"];

export function CallSkeletonRows({ showBranch, dropLast = false }: { showBranch: boolean; dropLast?: boolean }) {
  const [ref, count] = useFitCount<HTMLTableRowElement>("viewport");
  return Array.from({ length: dropLast ? Math.max(1, count - 1) : count }).map((_, i) => (
    <TableRow key={i} ref={i === 0 ? ref : undefined} aria-hidden className="hover:bg-transparent">
      <TableCell className="py-2.5 pl-4">
        <Skeleton className={`h-3.5 ${NAME_WIDTHS[i % NAME_WIDTHS.length]}`} />
        <Skeleton className="mt-1.5 h-3 w-24" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-3.5 w-20" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-5 w-20 rounded-md" />
      </TableCell>
      <TableCell>
        <Skeleton className={`h-3.5 ${AGENT_WIDTHS[i % AGENT_WIDTHS.length]}`} />
      </TableCell>
      {showBranch && (
        <TableCell>
          <Skeleton className="h-3.5 w-24" />
        </TableCell>
      )}
      <TableCell>
        <Skeleton className="ml-auto h-3.5 w-12" />
      </TableCell>
      <TableCell>
        <Skeleton className="h-3.5 w-32" />
      </TableCell>
      <TableCell className="pr-4">
        <div className="flex justify-end gap-1">
          <Skeleton className="size-7 rounded-md" />
          <Skeleton className="size-7 rounded-md" />
        </div>
      </TableCell>
    </TableRow>
  ));
}

export function CallsTableSkeleton({ showBranch = false }: { showBranch?: boolean }) {
  const heads = ["w-16", "w-10", "w-12", "w-20", ...(showBranch ? ["w-14"] : [])];
  return (
    <div aria-busy="true" aria-label="Loading calls" className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {heads.map((w, i) => (
              <TableHead key={i} className={i === 0 ? "pl-4" : undefined}>
                <Skeleton className={`h-3 ${w}`} />
              </TableHead>
            ))}
            <TableHead>
              <Skeleton className="ml-auto h-3 w-16" />
            </TableHead>
            <TableHead>
              <Skeleton className="h-3 w-10" />
            </TableHead>
            <TableHead className="pr-4" />
          </TableRow>
        </TableHeader>
        <TableBody>
          <CallSkeletonRows showBranch={showBranch} />
        </TableBody>
      </Table>
    </div>
  );
}

export function CallsRows({ showBranch, children }: { showBranch: boolean; children: React.ReactNode }) {
  const [pending] = useNavTransition();
  return pending ? <CallSkeletonRows showBranch={showBranch} dropLast /> : children;
}

export function CallsBody({ empty, showBranch, children }: { empty: boolean; showBranch: boolean; children: React.ReactNode }) {
  const [pending] = useNavTransition();
  return pending && empty ? <CallsTableSkeleton showBranch={showBranch} /> : children;
}

export function HideWhileLoading({ children }: { children: React.ReactNode }) {
  const [pending] = useNavTransition();
  return pending ? null : children;
}
