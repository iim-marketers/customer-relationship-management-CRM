"use client";

import { useId, useState } from "react";
import { Area, AreaChart, Bar, BarChart, type BarShapeProps, CartesianGrid, LabelList, type LabelProps, Pie, PieChart, Rectangle, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartStyle, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { cn, percent } from "@/lib/utils";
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

export function sliceConfig(slices: Slice[]) {
  return Object.fromEntries(slices.map((s) => [s.key, { label: s.name, theme: s.color }])) satisfies ChartConfig;
}

export function DonutRing({
  slices,
  centerLabel,
  active,
  onActive,
  size = 176,
}: {
  slices: Slice[];
  centerLabel: string;
  active: string | null;
  onActive: (key: string | null) => void;
  size?: number;
}) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const pieData = slices
    .filter((s) => s.value > 0)
    .map((s) => ({ ...s, fill: `var(--color-${s.key})`, fillOpacity: active === null || active === s.key ? 1 : 0.3 }));

  return (
    <div className="relative mx-auto shrink-0 [&_.recharts-sector]:outline-hidden [&_.recharts-surface]:outline-hidden" style={{ width: size, height: size }}>
      <PieChart width={size} height={size}>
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
          innerRadius={Math.round(size * 0.33)}
          outerRadius={Math.round(size * 0.49)}
          cornerRadius={4}
          paddingAngle={pieData.length > 1 ? 2 : 0}
          stroke="none"
          startAngle={90}
          endAngle={-270}
          onMouseEnter={(_, i) => onActive(pieData[i]?.key ?? null)}
          onMouseLeave={() => onActive(null)}
          isAnimationActive={false}
        />
      </PieChart>
      <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
        <div className="text-2xl font-semibold tracking-tight">{total.toLocaleString()}</div>
        <div className="text-xs text-muted-foreground">{centerLabel}</div>
      </div>
    </div>
  );
}

export function DonutChart({ slices, centerLabel, size, className }: { slices: Slice[]; centerLabel: string; size?: number; className?: string }) {
  const chartId = `chart-${useId().replace(/:/g, "")}`;
  const [active, setActive] = useState<string | null>(null);

  return (
    <div data-chart={chartId} className={cn("flex flex-col items-center gap-5 text-xs", className)}>
      <ChartStyle id={chartId} config={sliceConfig(slices)} />
      <DonutRing slices={slices} centerLabel={centerLabel} active={active} onActive={setActive} size={size} />
      <ul className="grid w-full divide-x rounded-lg border" style={{ gridTemplateColumns: `repeat(${slices.length}, minmax(0, 1fr))` }}>
        {slices.map((s) => (
          <li
            key={s.key}
            onMouseEnter={() => setActive(s.key)}
            onMouseLeave={() => setActive(null)}
            className={cn(
              "flex flex-col items-center gap-1 px-2 py-2.5 text-center transition-opacity first:rounded-l-lg last:rounded-r-lg",
              active === s.key && "bg-muted/60",
              active !== null && active !== s.key && "opacity-50",
            )}
          >
            <span className="flex max-w-full items-center gap-1.5 text-muted-foreground">
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: `var(--color-${s.key})` }} />
              <span className="truncate" title={s.name}>
                {s.name}
              </span>
            </span>
            <span className="text-lg font-semibold tabular-nums">{s.value.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
