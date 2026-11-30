"use client";

import { CalendarClockIcon, ChevronDownIcon, XIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { addDaysYmd, toZonedInput, weekStart } from "@/lib/dates";
import { cn } from "@/lib/utils";

const SLOTS = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);
const DEFAULT_TIME = "10:00";

type Preset = { label: string; wall: string };

function parse(wall: string) {
  const [ymd = "", hm = ""] = wall.split("T");
  return { ymd, hm: hm.slice(0, 5) };
}

function ymdToDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function dateToYmd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function timeLabel(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function wallLabel(wall: string) {
  const { ymd, hm } = parse(wall);
  const date = ymdToDate(ymd).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  return `${date}, ${timeLabel(hm)}`;
}

function buildPresets(tz: string): Preset[] {
  const now = new Date();
  const today = toZonedInput(now, tz).slice(0, 10);
  const inHour = toZonedInput(new Date(Math.ceil((now.getTime() + 3_600_000) / 900_000) * 900_000), tz);
  const hour = Number(toZonedInput(now, tz).slice(11, 13));
  return [
    { label: "In 1 hour", wall: inHour },
    ...(hour < 17 ? [{ label: "This evening", wall: `${today}T18:00` }] : []),
    { label: "Tomorrow", wall: `${addDaysYmd(today, 1)}T${DEFAULT_TIME}` },
    { label: "In 3 days", wall: `${addDaysYmd(today, 3)}T${DEFAULT_TIME}` },
    { label: "Next week", wall: `${addDaysYmd(weekStart(today), 7)}T${DEFAULT_TIME}` },
  ];
}

export function DateTimePicker({
  id,
  name,
  value,
  defaultValue = "",
  onChange,
  required,
  tz,
  presets = true,
  placeholder = "Pick date & time",
  className,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (wall: string) => void;
  required?: boolean;
  tz?: string;
  presets?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [inner, setInner] = useState(defaultValue);
  const wall = value ?? inner;
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState<Date | undefined>();
  const [quick, setQuick] = useState<Preset[]>([]);
  const [todayYmd, setTodayYmd] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const { ymd, hm } = parse(wall);
  const clearable = !!wall && !required;
  const slots = hm && !SLOTS.includes(hm) ? [...SLOTS, hm].sort() : SLOTS;

  const set = (next: string) => {
    if (value === undefined) setInner(next);
    onChange?.(next);
  };

  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      const list = listRef.current;
      const target = list?.querySelector<HTMLElement>('[data-active="true"]') ?? list?.querySelector<HTMLElement>(`[data-slot-time="${DEFAULT_TIME}"]`);
      if (list && target) list.scrollTop = target.offsetTop - list.clientHeight / 2 + target.clientHeight / 2;
    });
    return () => cancelAnimationFrame(id);
  }, [open, hm]);

  const onOpenChange = (next: boolean) => {
    if (next) {
      const zone = tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
      const today = toZonedInput(new Date(), zone).slice(0, 10);
      setTodayYmd(today);
      setQuick(presets ? buildPresets(zone) : []);
      setMonth(ymdToDate(ymd || today));
    }
    setOpen(next);
  };

  const pickPreset = (p: Preset) => {
    set(p.wall);
    setMonth(ymdToDate(p.wall.slice(0, 10)));
    setOpen(false);
  };

  return (
    <div className={cn("relative", className)}>
      {name && (
        <input
          tabIndex={-1}
          aria-hidden
          name={name}
          value={wall}
          required={required}
          onChange={() => {}}
          className="pointer-events-none absolute inset-0 opacity-0"
        />
      )}
      <Popover open={open} onOpenChange={onOpenChange} modal>
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            className={cn("h-8 w-full justify-start gap-2 px-2.5 font-normal", !wall && "text-muted-foreground")}
          >
            <CalendarClockIcon className="text-muted-foreground" />
            <span className="truncate">{wall ? wallLabel(wall) : placeholder}</span>
            <ChevronDownIcon className={cn("ml-auto text-muted-foreground", clearable && "invisible")} />
          </Button>
        </PopoverTrigger>
        {clearable && (
          <button
            type="button"
            aria-label="Clear date"
            onClick={() => set("")}
            className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <XIcon className="size-3.5" />
          </button>
        )}
        <PopoverContent align="start" className="w-auto max-w-[calc(100vw-1.5rem)] gap-0 overflow-hidden p-0">
          {quick.length > 0 && (
            <div className="w-0 min-w-full border-b px-2.5 pt-2.5 pb-1.5">
              <div
                onWheel={(e) => {
                  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
                }}
                className="flex gap-1.5 overflow-x-auto pb-2 [&::-webkit-scrollbar]:h-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-muted-foreground/30 hover:[&::-webkit-scrollbar-thumb]:bg-muted-foreground/50 [&::-webkit-scrollbar-track]:rounded-full [&::-webkit-scrollbar-track]:bg-muted"
              >
                {quick.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => pickPreset(p)}
                    className={cn(
                      "shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition hover:border-primary/50 hover:bg-primary/5 hover:text-primary",
                      p.wall === wall && "border-primary bg-primary/10 text-primary",
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row">
            <Calendar
              mode="single"
              month={month}
              onMonthChange={setMonth}
              selected={ymd ? ymdToDate(ymd) : undefined}
              onSelect={(d) => d && set(`${dateToYmd(d)}T${hm || DEFAULT_TIME}`)}
              today={todayYmd ? ymdToDate(todayYmd) : undefined}
              className="p-3 [--cell-size:--spacing(8.5)]"
            />
            <div className="flex flex-col border-t sm:w-32 sm:border-t-0 sm:border-l">
              <div className="px-3 pt-3 pb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">Time</div>
              <div
                ref={listRef}
                onWheel={(e) => e.stopPropagation()}
                className="relative flex h-40 flex-col gap-0.5 overflow-y-auto px-2 pb-2 [scrollbar-width:thin] sm:h-66"
              >
                {slots.map((t) => {
                  const active = t === hm;
                  return (
                    <button
                      key={t}
                      type="button"
                      data-slot-time={t}
                      data-active={active}
                      onClick={() => set(`${ymd || todayYmd}T${t}`)}
                      className={cn(
                        "shrink-0 rounded-md px-2.5 py-1.5 text-left text-sm tabular-nums transition-colors hover:bg-muted",
                        active && "bg-primary font-medium text-primary-foreground hover:bg-primary",
                      )}
                    >
                      {timeLabel(t)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 border-t bg-muted/40 px-3 py-2">
            <span className="truncate text-xs text-muted-foreground">{wall ? wallLabel(wall) : "Nothing selected"}</span>
            <div className="flex shrink-0 gap-1.5">
              {clearable && (
                <Button type="button" variant="ghost" size="sm" onClick={() => set("")}>
                  Clear
                </Button>
              )}
              <Button type="button" size="sm" onClick={() => setOpen(false)}>
                Done
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
