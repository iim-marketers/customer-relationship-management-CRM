"use client";

import { useId, useState } from "react";
import { Area, AreaChart, Bar, BarChart, type BarShapeProps, CartesianGrid, LabelList, type LabelProps, Pie, PieChart, Rectangle, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartStyle, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { cn, percent } from "@/lib/utils";
import type { BreakdownRow } from "./breakdown-table";
import { SERIES, type Swatch } from "./palette";
import type { Grain, TrendPoint } from "./trend";

const ROW_HEIGHT = 40;

function formatKey(key: string, grain: Grain, mode: "tick" | "full") {
  const d = new Date(`${key}T00:00:00Z`);
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", ...o }).format(d);
  if (grain === "month") return mode === "tick" ? f({ month: "short", year: "2-digit" }) : f({ month: "long", year: "numeric" });
  if (grain === "week") return mode === "tick" ? f({ day: "numeric", month: "short" }) : `Week of ${f({ day: "numeric", month: "short", year: "numeric" })}`;
  return mode === "tick" ? f({ day: "numeric", month: "short" }) : f({ weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

const truncate = (n: number) => (s: string) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function CategoryTick({ x, y, payload }: { x?: number | string; y?: number | string; payload?: { value?: unknown } }) {
  const name = String(payload?.value ?? "");
  return (
    <text x={Number(x)} y={Number(y)} dy={4} textAnchor="end" className="fill-muted-foreground text-xs">
      <title>{name}</title>
      {truncate(17)(name)}
    </text>
  );
}

function EndLabel({ x, y, width, height, value }: LabelProps) {
  return (
    <text
      x={Number(x) + Number(width) + 8}
      y={Number(y) + Number(height) / 2}
      dominantBaseline="central"
      className="fill-foreground text-xs font-medium tabular-nums"
    >
      {value}
    </text>
  );
}

function TipCard({ title, rows }: { title: string; rows: { label: string; value: React.ReactNode; color?: string }[] }) {
  return (
    <div className="grid min-w-40 gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-2 text-xs shadow-xl">
      <div className="font-medium">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2">
          {r.color && <span className="h-2.5 w-1 shrink-0 rounded-[2px]" style={{ backgroundColor: r.color }} />}
          <span className="text-muted-foreground">{r.label}</span>
          <span className="ml-auto pl-3 font-medium text-foreground tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

const trendConfig = {
  count: { label: "Leads", theme: SERIES[0] },
  converted: { label: "Converted", theme: SERIES[1] },
} satisfies ChartConfig;

export function TrendChart({ data, grain }: { data: TrendPoint[]; grain: Grain }) {
  const id = useId().replace(/:/g, "");
  return (
    <ChartContainer config={trendConfig} className="aspect-auto h-72 w-full">
      <AreaChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
        <defs>
          {(["count", "converted"] as const).map((k) => (
            <linearGradient key={k} id={`${id}-${k}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={`var(--color-${k})`} stopOpacity={0.24} />
              <stop offset="100%" stopColor={`var(--color-${k})`} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="key" tickLine={false} axisLine={false} tickMargin={10} minTickGap={32} tickFormatter={(k) => formatKey(String(k), grain, "tick")} />
        <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={36} />
        <ChartTooltip
          cursor={{ strokeWidth: 1 }}
          content={<ChartTooltipContent indicator="line" className="min-w-44" labelFormatter={(v) => formatKey(String(v), grain, "full")} />}
        />
        <ChartLegend content={<ChartLegendContent />} />
        {(["count", "converted"] as const).map((k) => (
          <Area
            key={k}
            dataKey={k}
            type="monotone"
            stroke={`var(--color-${k})`}
            strokeWidth={2}
            fill={`url(#${id}-${k})`}
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  );
}

type StageRow = { name: string; count: number; color: string; kind: string };

export function StageChart({ stages, total }: { stages: StageRow[]; total: number }) {
  const data = stages.map((s) => ({ ...s, share: percent(s.count, total), tip: `${s.count.toLocaleString()} · ${percent(s.count, total)}` }));
  return (
    <ChartContainer config={{ count: { label: "Leads" } }} className="aspect-auto w-full" style={{ height: data.length * ROW_HEIGHT }}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 84, left: 0, bottom: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide domain={[0, "dataMax"]} />
        <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={128} tick={<CategoryTick />} />
        <ChartTooltip
          cursor={{ fill: "var(--muted)", fillOpacity: 0.6 }}
          content={({ active, payload }) => {
            const row = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
            if (!row) return null;
            return (
              <TipCard
                title={row.name}
                rows={[
                  { label: "Leads", value: row.count.toLocaleString(), color: row.color },
                  { label: "Share of total", value: row.share },
                  { label: "Stage type", value: row.kind === "won" ? "Won" : row.kind === "lost" ? "Lost" : "Open" },
                ]}
              />
            );
          }}
        />
        <Bar
          dataKey="count"
          maxBarSize={24}
          minPointSize={2}
          shape={(p: BarShapeProps) => <Rectangle {...p} radius={[0, 4, 4, 0]} fill={(p.payload as StageRow).color} />}
          isAnimationActive={false}
        >
          <LabelList dataKey="tip" content={EndLabel} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

export type Slice = { key: string; name: string; value: number; color: Swatch; note?: string };

export function DonutChart({ slices, centerLabel, className }: { slices: Slice[]; centerLabel: string; className?: string }) {
  const chartId = `chart-${useId().replace(/:/g, "")}`;
  const [active, setActive] = useState<string | null>(null);
  const total = slices.reduce((s, x) => s + x.value, 0);
  const config = Object.fromEntries(slices.map((s) => [s.key, { label: s.name, theme: s.color }])) satisfies ChartConfig;
  const pieData = slices
    .filter((s) => s.value > 0)
    .map((s) => ({ ...s, fill: `var(--color-${s.key})`, fillOpacity: active === null || active === s.key ? 1 : 0.3 }));

  return (
    <div
      data-chart={chartId}
      className={cn("flex flex-col gap-5 text-xs sm:flex-row sm:items-center [&_.recharts-sector]:outline-hidden [&_.recharts-surface]:outline-hidden", className)}
    >
      <ChartStyle id={chartId} config={config} />
      <div className="relative mx-auto size-44 shrink-0">
        <PieChart width={176} height={176}>
          <ChartTooltip
            cursor={false}
            wrapperStyle={{ zIndex: 10 }}
            content={({ active: on, payload }) => {
              const s = on ? (payload?.[0]?.payload as Slice | undefined) : undefined;
              if (!s) return null;
              return (
                <TipCard
                  title={s.name}
                  rows={[
                    { label: "Count", value: s.value.toLocaleString(), color: `var(--color-${s.key})` },
                    { label: "Share", value: percent(s.value, total) },
                    ...(s.note ? [{ label: "Detail", value: s.note }] : []),
                  ]}
                />
              );
            }}
          />
          <Pie
            data={pieData}
            dataKey="value"
            nameKey="name"
            innerRadius={58}
            outerRadius={86}
            cornerRadius={4}
            paddingAngle={pieData.length > 1 ? 2 : 0}
            stroke="none"
            startAngle={90}
            endAngle={-270}
            onMouseEnter={(_, i) => setActive(pieData[i]?.key ?? null)}
            onMouseLeave={() => setActive(null)}
            isAnimationActive={false}
          />
        </PieChart>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <div className="text-2xl font-semibold tracking-tight">{total.toLocaleString()}</div>
          <div className="text-xs text-muted-foreground">{centerLabel}</div>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-0.5">
        {slices.map((s) => (
          <li
            key={s.key}
            onMouseEnter={() => setActive(s.key)}
            onMouseLeave={() => setActive(null)}
            className={cn(
              "flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-opacity",
              active === s.key && "bg-muted/60",
              active !== null && active !== s.key && "opacity-50",
            )}
          >
            <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: `var(--color-${s.key})` }} />
            <span className="min-w-0 flex-1" title={s.name}>
              <span className="block truncate">{s.name}</span>
              {s.note && <span className="block truncate text-xs text-muted-foreground">{s.note}</span>}
            </span>
            <span className="font-semibold tabular-nums">{s.value.toLocaleString()}</span>
            <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">{percent(s.value, total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const convConfig = {
  converted: { label: "Converted", theme: SERIES[1] },
  open: { label: "Not converted", theme: SERIES[0] },
} satisfies ChartConfig;

const MAX_BARS = 8;

export function ConversionChart({ rows }: { rows: BreakdownRow[] }) {
  const sorted = [...rows].sort((a, b) => b.count - a.count);
  const head = sorted.length > MAX_BARS ? sorted.slice(0, MAX_BARS - 1) : sorted;
  const tail = sorted.slice(head.length);
  const folded = tail.length
    ? [...head, { name: `Other (${tail.length})`, count: tail.reduce((s, r) => s + r.count, 0), converted: tail.reduce((s, r) => s + r.converted, 0) }]
    : head;
  const data = folded.map((r) => ({
    ...r,
    open: r.count - r.converted,
    rate: percent(r.converted, r.count),
    tip: `${r.count.toLocaleString()} · ${percent(r.converted, r.count)}`,
  }));

  return (
    <ChartContainer config={convConfig} className="aspect-auto w-full" style={{ height: data.length * ROW_HEIGHT + 36 }}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 84, left: 0, bottom: 0 }} barCategoryGap={8}>
        <XAxis type="number" hide domain={[0, "dataMax"]} />
        <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={128} tick={<CategoryTick />} />
        <ChartTooltip
          cursor={{ fill: "var(--muted)", fillOpacity: 0.6 }}
          content={({ active, payload }) => {
            const row = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
            if (!row) return null;
            return (
              <TipCard
                title={row.name}
                rows={[
                  { label: "Leads", value: row.count.toLocaleString() },
                  { label: "Converted", value: row.converted.toLocaleString(), color: "var(--color-converted)" },
                  { label: "Not converted", value: row.open.toLocaleString(), color: "var(--color-open)" },
                  { label: "Conversion rate", value: row.rate },
                ]}
              />
            );
          }}
        />
        <ChartLegend verticalAlign="top" content={<ChartLegendContent className="justify-start pt-0 pb-3 sm:pl-32" />} />
        <Bar dataKey="converted" stackId="a" fill="var(--color-converted)" maxBarSize={24} stroke="var(--card)" strokeWidth={2} isAnimationActive={false} />
        <Bar dataKey="open" stackId="a" fill="var(--color-open)" maxBarSize={24} radius={[0, 4, 4, 0]} stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
          <LabelList dataKey="tip" content={EndLabel} />
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}
