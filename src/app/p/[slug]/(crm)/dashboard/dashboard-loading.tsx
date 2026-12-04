"use client";

import { useNavTransition } from "@/components/crm/nav-transition";
import { Skeleton } from "@/components/ui/skeleton";

export function DashboardBodySkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard" className="flex flex-col gap-6 pt-2">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-32 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-44 rounded-lg" />
      <div className="grid gap-6 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-64 rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export function DashboardBody({ children }: { children: React.ReactNode }) {
  const [pending] = useNavTransition();
  return pending ? <DashboardBodySkeleton /> : children;
}
