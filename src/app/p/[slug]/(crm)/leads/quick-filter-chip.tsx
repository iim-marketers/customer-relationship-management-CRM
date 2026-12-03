"use client";

import { useFilterParams } from "@/components/crm/filter-params";
import { cn } from "@/lib/utils";

export function QuickFilterChip({
  param,
  value,
  label,
  count,
  icon,
  tone,
  urgent = false,
}: {
  param: string;
  value: string;
  label: string;
  count: number;
  icon: React.ReactNode;
  tone?: string;
  urgent?: boolean;
}) {
  const { params, navigate } = useFilterParams();
  const active = params.get(param) === value;

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => {
        const next = new URLSearchParams(params);
        if (active) next.delete(param);
        else next.set(param, value);
        next.delete("page");
        navigate(next);
      }}
      className={cn(
        "flex h-7 shrink-0 items-center gap-1.5 rounded-full border bg-card px-2.5 text-xs font-medium text-foreground/80 shadow-xs transition hover:border-primary/40 hover:text-foreground",
        active && "border-primary bg-primary/10 text-primary hover:border-primary hover:text-primary",
      )}
    >
      <span className={cn("flex", !active && tone)}>{icon}</span>
      {label}
      <span
        className={cn(
          "rounded-full bg-muted px-1.5 text-[11px] font-semibold tabular-nums",
          active && "bg-primary text-primary-foreground",
          !active && urgent && count > 0 && "bg-destructive/12 text-destructive",
        )}
      >
        {count.toLocaleString("en-IN")}
      </span>
    </button>
  );
}
