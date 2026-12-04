import { addDaysYmd } from "@/lib/dates";

export type Grain = "day" | "week" | "month";
export type TrendPoint = { key: string; count: number; converted: number };

function bucketOf(ymd: string, grain: Grain) {
  if (grain === "day") return ymd;
  if (grain === "month") return `${ymd.slice(0, 7)}-01`;
  const dow = new Date(`${ymd}T00:00:00Z`).getUTCDay();
  return addDaysYmd(ymd, -((dow + 6) % 7));
}

function nextBucket(key: string, grain: Grain) {
  if (grain === "day") return addDaysYmd(key, 1);
  if (grain === "week") return addDaysYmd(key, 7);
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function buildTrend(
  rows: { day: string; count: number; converted: number }[],
  from: string | null,
  to: string,
): { grain: Grain; points: TrendPoint[] } {
  if (rows.length === 0) return { grain: "day", points: [] };
  const start = from ?? rows[0].day;
  const last = rows[rows.length - 1].day;
  const end = to < last ? last : to;
  const span = daysBetween(start, end);
  const grain: Grain = span <= 92 ? "day" : span <= 548 ? "week" : "month";

  const sums = new Map<string, TrendPoint>();
  for (let k = bucketOf(start, grain); k <= end; k = nextBucket(k, grain)) {
    sums.set(k, { key: k, count: 0, converted: 0 });
  }
  for (const r of rows) {
    const k = bucketOf(r.day, grain);
    const p = sums.get(k) ?? { key: k, count: 0, converted: 0 };
    p.count += r.count;
    p.converted += r.converted;
    sums.set(k, p);
  }
  return { grain, points: [...sums.values()].sort((a, b) => a.key.localeCompare(b.key)) };
}
