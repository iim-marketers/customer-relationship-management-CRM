"use client";

import {
  CornerDownLeftIcon,
  Loader2Icon,
  SearchIcon,
  SearchXIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import { cn, initials } from "@/lib/utils";

export type PickedRecord = {
  kind: "lead" | "contact";
  id: string;
  name: string;
  phone: string | null;
};

export function RecordPicker({
  projectId,
  contactLabel,
  value,
  onChange,
  kinds = ["lead", "contact"],
}: {
  projectId: string;
  contactLabel: string;
  value: PickedRecord | null;
  onChange: (r: PickedRecord | null) => void;
  kinds?: ("lead" | "contact")[];
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PickedRecord[]>([]);
  const [searchedFor, setSearchedFor] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const listId = useId();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const kindKey = kinds.join(",");
  const term = q.trim();
  const active = term.length >= 2;
  const loading = active && searchedFor !== term;

  useEffect(() => {
    clearTimeout(timer.current);
    if (term.length < 2) return;
    let stale = false;
    timer.current = setTimeout(async () => {
      const supabase = createClient();
      const safe = term.replace(/[%,()]/g, " ");
      const filter = `name.ilike.%${safe}%,phone.ilike.%${safe}%`;
      const [leads, contacts] = await Promise.all([
        kindKey.includes("lead")
          ? supabase
              .from("leads")
              .select("id, name, phone")
              .eq("project_id", projectId)
              .or(filter)
              .limit(6)
          : Promise.resolve({ data: [] }),
        kindKey.includes("contact")
          ? supabase
              .from("contacts")
              .select("id, name, phone")
              .eq("project_id", projectId)
              .or(filter)
              .limit(6)
          : Promise.resolve({ data: [] }),
      ]);
      if (stale) return;
      setResults([
        ...(contacts.data ?? []).map((r) => ({
          kind: "contact" as const,
          ...r,
        })),
        ...(leads.data ?? []).map((r) => ({ kind: "lead" as const, ...r })),
      ]);
      setSearchedFor(term);
      setHighlight(0);
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer.current);
    };
  }, [term, projectId, kindKey]);

  const singular = contactLabel.replace(/s$/, "");
  const groups = (["contact", "lead"] as const)
    .filter((k) => kinds.includes(k))
    .map((k) => ({
      kind: k,
      label: k === "lead" ? "Leads" : contactLabel,
      rows: results.filter((r) => r.kind === k),
    }))
    .filter((g) => g.rows.length > 0);
  const ordered = groups.flatMap((g) => g.rows);
  const showHeadings = kinds.length > 1;

  const pick = (r: PickedRecord) => {
    onChange(r);
    setQ("");
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (ordered.length)
        setHighlight(
          (i) =>
            (i + (e.key === "ArrowDown" ? 1 : ordered.length - 1)) %
            ordered.length,
        );
    } else if (e.key === "Enter" && open && ordered[highlight]) {
      e.preventDefault();
      pick(ordered[highlight]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  };

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-lg border bg-muted/40 px-3 py-2">
        <Avatar name={value.name} kind={value.kind} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{value.name}</div>
          <div className="text-xs text-muted-foreground">
            {value.kind === "lead" ? "Lead" : singular} ·{" "}
            {value.phone ?? "No phone"}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="Clear"
        >
          <XIcon className="size-4" />
        </button>
      </div>
    );
  }

  let index = -1;
  return (
    <div className="relative">
      <SearchIcon className="pointer-events-none absolute top-2 left-3 size-4 text-muted-foreground" />
      <Input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder="Search by name or phone…"
        className="pr-9 pl-8"
        role="combobox"
        aria-expanded={open && active}
        aria-controls={listId}
        aria-activedescendant={
          open && ordered[highlight] ? `${listId}-${highlight}` : undefined
        }
        aria-busy={loading}
        autoComplete="off"
      />
      {loading && (
        <Loader2Icon
          aria-label="Searching"
          className="absolute top-2.5 right-3 size-4 animate-spin text-muted-foreground"
        />
      )}
      {open && active && (!loading || results.length > 0) && (
        <div
          id={listId}
          role="listbox"
          onMouseDown={(e) => e.preventDefault()}
          className={cn(
            "absolute z-50 mt-1.5 max-h-72 w-full overflow-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-black/5 transition-opacity",
            loading && "opacity-70",
          )}
        >
          {ordered.length === 0 ? (
            <div className="flex flex-col items-center gap-1 px-3 py-6 text-center">
              <SearchXIcon className="size-5 text-muted-foreground/70" />
              <span className="text-sm font-medium">
                No matches for “{term}”
              </span>
              <span className="text-xs text-muted-foreground">
                Try a different name or phone number.
              </span>
            </div>
          ) : (
            groups.map((g) => (
              <div
                key={g.kind}
                role="group"
                aria-label={g.label}
                className="not-first:mt-1 not-first:border-t not-first:pt-1"
              >
                {showHeadings && (
                  <div className="px-2 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    {g.label}
                  </div>
                )}
                {g.rows.map((r) => {
                  index += 1;
                  const i = index;
                  const selected = i === highlight;
                  return (
                    <div
                      key={`${r.kind}-${r.id}`}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setHighlight(i)}
                      onClick={() => pick(r)}
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5",
                        selected && "bg-accent text-accent-foreground",
                      )}
                    >
                      <Avatar name={r.name} kind={r.kind} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium">
                          <Highlight text={r.name} term={term} />
                        </div>
                        <div className="truncate text-xs text-muted-foreground tabular-nums">
                          {r.phone ? (
                            <Highlight text={r.phone} term={term} />
                          ) : (
                            "No phone"
                          )}
                        </div>
                      </div>
                      {selected && (
                        <CornerDownLeftIcon className="size-3.5 shrink-0 text-muted-foreground" />
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

function Avatar({ name, kind }: { name: string; kind: PickedRecord["kind"] }) {
  return (
    <span
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold",
        kind === "lead" ? "bg-info/10 text-info" : "bg-success/10 text-success",
      )}
    >
      {initials(name)}
    </span>
  );
}

function Highlight({ text, term }: { text: string; term: string }) {
  const at = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1;
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded-sm bg-primary/15 px-px text-inherit">
        {text.slice(at, at + term.length)}
      </mark>
      {text.slice(at + term.length)}
    </>
  );
}
