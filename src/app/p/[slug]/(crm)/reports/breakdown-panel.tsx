"use client";

import { ChartBarIcon, TableIcon } from "lucide-react";
import { useState } from "react";
import { EmptyState, Panel } from "@/components/crm/panel";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { type BreakdownRow, BreakdownTable } from "./breakdown-table";
import { ConversionChart } from "./charts";

export function BreakdownPanel({
  title,
  rows,
  label,
  noun,
  className,
}: {
  title: string;
  rows: BreakdownRow[];
  label: string;
  noun: string;
  className?: string;
}) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const toggle = (
    <Tabs value={view} onValueChange={(v) => setView(v as "chart" | "table")}>
      <TabsList className="h-7">
        <TabsTrigger value="chart" className="px-2 text-xs" aria-label="Chart view">
          <ChartBarIcon className="size-3.5" />
          Chart
        </TabsTrigger>
        <TabsTrigger value="table" className="px-2 text-xs" aria-label="Table view">
          <TableIcon className="size-3.5" />
          Table
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );

  return (
    <Panel title={title} action={rows.length > 0 ? toggle : undefined} className={className} bodyClassName={view === "table" && rows.length > 0 ? "p-0" : undefined}>
      {rows.length === 0 ? (
        <EmptyState>No leads in this scope.</EmptyState>
      ) : view === "chart" ? (
        <ConversionChart rows={rows} />
      ) : (
        <BreakdownTable rows={rows} label={label} noun={noun} />
      )}
    </Panel>
  );
}
