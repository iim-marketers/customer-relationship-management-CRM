"use client";

import { RefreshCwIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic } from "react";
import { useNavTransition } from "@/components/crm/nav-transition";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function RefreshButton() {
  const router = useRouter();
  const [, start] = useNavTransition();
  const [refreshing, setRefreshing] = useOptimistic(false);
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() =>
        start(() => {
          setRefreshing(true);
          router.refresh();
        })
      }
      disabled={refreshing}
      aria-label="Refresh"
      title="Refresh"
    >
      <RefreshCwIcon className={cn(refreshing && "animate-spin")} />
    </Button>
  );
}
