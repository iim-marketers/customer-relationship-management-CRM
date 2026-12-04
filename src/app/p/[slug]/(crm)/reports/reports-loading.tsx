"use client";

import { useNavTransition } from "@/components/crm/nav-transition";
import { Skeleton } from "@/components/ui/skeleton";

export function ReportsBodySkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading report" className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-88 rounded-lg" />
      <div className="grid gap-4 lg:grid-cols-5">
        <Skeleton className="h-72 rounded-lg lg:col-span-3" />
        <Skeleton className="h-72 rounded-lg lg:col-span-2" />
      </div>
      <Skeleton className="h-72 rounded-lg" />
      <Skeleton className="h-72 rounded-lg" />
    </div>
  );
}

export function ReportsBody({ children }: { children: React.ReactNode }) {
  const [pending] = useNavTransition();
  return pending ? <ReportsBodySkeleton /> : children;
}
