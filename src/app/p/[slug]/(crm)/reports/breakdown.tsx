"use client";

import { ChevronDownIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { type ChartConfig, ChartStyle } from "@/components/ui/chart";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn, percent } from "@/lib/utils";
import { DonutRing, type Slice, sliceConfig } from "./charts";
import { SERIES } from "./palette";

export type BreakdownRow = { name: string; count: number; converted: number };
type ListRow = BreakdownRow & { group?: string; swatch?: string; tag?: string };

const convConfig = {
  converted: { label: "Converted", theme: SERIES[1] },
  open: { label: "Not converted", theme: SERIES[0] },
} satisfies ChartConfig;

function Key({ token, label }: { token: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap">
      <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: `var(--color-${token})` }} />
      {label}
    </span>
  );
}

function SplitBar({ count, converted, max, className }: { count: number; converted: number; max: number; className?: string }) {
  const open = count - converted;
  return (
    <div className={cn("flex h-2.5", className)}>
      <div className="flex gap-0.5 overflow-hidden rounded-r-lg" style={{ width: `${count ? Math.max(1.5, (count / max) * 100) : 0}%` }}>
        {converted > 0 && <span className="min-w-0.5 basis-0" style={{ flexGrow: converted, backgroundColor: "var(--color-converted)" }} />}
        {open > 0 && <span className="min-w-0.5 basis-0" style={{ flexGrow: open, backgroundColor: "var(--color-open)" }} />}
      </div>
    </div>
  );
}

export function ConversionList({
  rows,
  label,
  noun,
  total,
  limit = 8,
  active = null,
  onActive,
}: {
  rows: ListRow[];
  label: string;
  noun: string;
  total?: number;
  limit?: number;
  active?: string | null;
  onActive?: (group: string | null) => void;
}) {
  const chartId = `chart-${useId().replace(/:/g, "")}`;
  const [expanded, setExpanded] = useState(false);
  const sorted = useMemo(() => [...rows].sort((a, b) => b.count - a.count), [rows]);
  const visible = expanded ? sorted : sorted.slice(0, limit);
  const max = Math.max(1, ...rows.map((r) => r.count));
  const withShare = total !== undefined;
  const grid = withShare
    ? "grid-cols-[minmax(0,1fr)_3rem_3.5rem_3.5rem] sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)_3rem_3.5rem_3.5rem]"
    : "grid-cols-[minmax(0,1fr)_3rem_3.5rem] sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3rem_3.5rem]";

  return (
    <div data-chart={chartId}>
      <ChartStyle id={chartId} config={convConfig} />
      <div className={cn("grid items-center gap-x-3 border-b px-2 pb-2 text-[11px] font-medium tracking-wider text-muted-foreground uppercase", grid)}>
        <span>{label}</span>
        <span className="hidden items-center gap-3 tracking-normal normal-case sm:flex">
          <Key token="converted" label="Converted" />
          <Key token="open" label="Not converted" />
        </span>
        <span className="text-right">Leads</span>
        {withShare && <span className="text-right">Share</span>}
        <span className="text-right">Conv.</span>
      </div>

      <ul className="mt-1 space-y-0.5">
        {visible.map((r) => {
          const hot = active !== null && r.group === active;
          const dim = active !== null && r.group !== active;
          return (
            <li key={r.name}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    tabIndex={0}
                    onMouseEnter={() => onActive?.(r.group ?? null)}
                    onMouseLeave={() => onActive?.(null)}
                    className={cn(
                      "grid items-center gap-x-3 gap-y-1.5 rounded-md px-2 py-2 text-sm transition-opacity outline-none hover:bg-muted/50 focus-visible:bg-muted/50",
                      grid,
                      hot && "bg-muted/50",
                      dim && "opacity-40",
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {r.swatch && <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: r.swatch }} />}
                      <span className="truncate font-medium">{r.name}</span>
                      {r.tag && (
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] leading-none font-medium text-muted-foreground">{r.tag}</span>
                      )}
                    </span>
                    <SplitBar count={r.count} converted={r.converted} max={max} className="order-last col-span-full sm:order-0 sm:col-span-1" />
                    <span className="text-right font-semibold tabular-nums">{r.count.toLocaleString()}</span>
                    {withShare && <span className="text-right text-xs text-muted-foreground tabular-nums">{percent(r.count, total)}</span>}
                    <span className={cn("text-right tabular-nums", !r.converted && "text-muted-foreground")}>{percent(r.converted, r.count)}</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top" className="block min-w-44 px-3 py-2">
                  <div className="mb-1.5 font-semibold">{r.name}</div>
                  <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
                    <dt className="opacity-70">Leads</dt>
                    <dd className="text-right font-medium tabular-nums">{r.count.toLocaleString()}</dd>
                    {withShare && (
                      <>
                        <dt className="opacity-70">Share</dt>
                        <dd className="text-right font-medium tabular-nums">{percent(r.count, total)}</dd>
                      </>
                    )}
                    <dt className="opacity-70">Converted</dt>
                    <dd className="text-right font-medium tabular-nums">{r.converted.toLocaleString()}</dd>
                    <dt className="opacity-70">Not converted</dt>
                    <dd className="text-right font-medium tabular-nums">{(r.count - r.converted).toLocaleString()}</dd>
                    <dt className="opacity-70">Conversion rate</dt>
                    <dd className="text-right font-medium tabular-nums">{percent(r.converted, r.count)}</dd>
                  </dl>
                  {r.tag === "Other" && <p className="-mx-3 mt-1.5 border-t border-background/20 px-3 pt-1.5"><span className="opacity-70">Grouped as “Other” in the chart</span></p>}
                </TooltipContent>
              </Tooltip>
            </li>
          );
        })}
      </ul>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-3 sm:hidden">
          <Key token="converted" label="Converted" />
          <Key token="open" label="Not converted" />
        </span>
        {rows.length > limit && (
          <button type="button" onClick={() => setExpanded((v) => !v)} className="ml-auto flex items-center gap-1 font-medium whitespace-nowrap hover:text-foreground">
            {expanded ? "Show fewer" : `Show all ${rows.length} ${noun}`}
            <ChevronDownIcon className={cn("size-3.5 transition-transform", expanded && "rotate-180")} />
          </button>
        )}
      </div>
    </div>
  );
}

export function SourceBreakdown({ slices, rows }: { slices: Slice[]; rows: (BreakdownRow & { group: string })[] }) {
  const chartId = `chart-${useId().replace(/:/g, "")}`;
  const [active, setActive] = useState<string | null>(null);
  const total = rows.reduce((s, r) => s + r.count, 0);

  return (
    <div data-chart={chartId} className="flex flex-col gap-6 md:flex-row md:items-center md:gap-8">
      <ChartStyle id={chartId} config={sliceConfig(slices)} />
      <DonutRing slices={slices} centerLabel="leads" active={active} onActive={setActive} size={200} />
      <div className="min-w-0 flex-1">
        <ConversionList
          rows={rows.map((r) => ({ ...r, swatch: `var(--color-${r.group})`, tag: r.group === "other" ? "Other" : undefined }))}
          total={total}
          label="Source"
          noun="sources"
          active={active}
          onActive={setActive}
        />
      </div>
    </div>
  );
}
