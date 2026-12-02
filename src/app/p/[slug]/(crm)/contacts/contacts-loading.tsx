"use client";

import { useNavTransition } from "@/components/crm/nav-transition";
import { useFitCount } from "@/components/crm/use-fit-count";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const NAME_WIDTHS = ["w-28", "w-24", "w-32", "w-20", "w-28", "w-36", "w-24", "w-32"];
const SERVICE_WIDTHS = ["w-36", "w-24", "w-28", "w-32"];

export function ContactSkeletonRows({ showBranch, dropLast = false }: { showBranch: boolean; dropLast?: boolean }) {
  const [ref, count] = useFitCount<HTMLTableRowElement>("viewport");
  return Array.from({ length: dropLast ? Math.max(1, count - 1) : count }).map((_, i) => (
    <TableRow key={i} ref={i === 0 ? ref : undefined} aria-hidden className="hover:bg-transparent">
      <TableCell className="py-3 pl-4">
        <Skeleton className={`h-3.5 ${NAME_WIDTHS[i % NAME_WIDTHS.length]}`} />
      </TableCell>
      <TableCell>
        <Skeleton className="h-3.5 w-24" />
      </TableCell>
      {showBranch && (
        <TableCell>
          <Skeleton className="h-3.5 w-24" />
        </TableCell>
      )}
      <TableCell>
        <Skeleton className="h-3.5 w-24" />
      </TableCell>
      <TableCell>
        <Skeleton className={`h-3.5 ${SERVICE_WIDTHS[i % SERVICE_WIDTHS.length]}`} />
      </TableCell>
      <TableCell>
        <Skeleton className="ml-auto h-3.5 w-4" />
      </TableCell>
      <TableCell className="pr-4">
        <Skeleton className="h-3.5 w-20" />
      </TableCell>
    </TableRow>
  ));
}

export function ContactsTableSkeleton({ showBranch = false }: { showBranch?: boolean }) {
  const heads = ["w-20", "w-14", ...(showBranch ? ["w-14"] : []), "w-20", "w-14"];
  return (
    <div aria-busy="true" aria-label="Loading records" className="overflow-hidden rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {heads.map((w, i) => (
              <TableHead key={i} className={i === 0 ? "pl-4" : undefined}>
                <Skeleton className={`h-3 ${w}`} />
              </TableHead>
            ))}
            <TableHead>
              <Skeleton className="ml-auto h-3 w-24" />
            </TableHead>
            <TableHead className="pr-4">
              <Skeleton className="h-3 w-12" />
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <ContactSkeletonRows showBranch={showBranch} />
        </TableBody>
      </Table>
    </div>
  );
}

export function ContactsRows({ showBranch, children }: { showBranch: boolean; children: React.ReactNode }) {
  const [pending] = useNavTransition();
  return pending ? <ContactSkeletonRows showBranch={showBranch} dropLast /> : children;
}

export function ContactsBody({ empty, showBranch, children }: { empty: boolean; showBranch: boolean; children: React.ReactNode }) {
  const [pending] = useNavTransition();
  return pending && empty ? <ContactsTableSkeleton showBranch={showBranch} /> : children;
}

export function HideWhileLoading({ children }: { children: React.ReactNode }) {
  const [pending] = useNavTransition();
  return pending ? null : children;
}
