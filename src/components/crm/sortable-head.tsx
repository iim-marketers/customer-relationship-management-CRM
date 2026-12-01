import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "lucide-react";
import { NavLink } from "@/components/crm/nav-transition";
import { TableHead } from "@/components/ui/table";
import { nextSort, type SortDir, type SortState, sortHref } from "@/lib/sorting";
import { cn } from "@/lib/utils";

type Base = {
  label: React.ReactNode;
  sortKey: string;
  sort: SortState | null;
  firstDir?: SortDir;
  align?: "left" | "right";
  className?: string;
};

type UrlMode = { pathname: string; searchParams: Record<string, string | undefined>; onSort?: never };
type StateMode = { onSort: (next: SortState | null) => void; pathname?: never; searchParams?: never };

export function SortableHead({ label, sortKey, sort, firstDir = "asc", align = "left", className, ...mode }: Base & (UrlMode | StateMode)) {
  const active = sort?.key === sortKey;
  const next = nextSort(sort, sortKey, firstDir);
  const Icon = !active ? ArrowUpDownIcon : sort.dir === "asc" ? ArrowUpIcon : ArrowDownIcon;
  const inner = cn(
    "group/sort -mx-1.5 inline-flex items-center gap-1 rounded px-1.5 py-1 font-[inherit] transition-colors hover:bg-muted hover:text-foreground",
    align === "right" && "flex-row-reverse",
    active && "text-foreground",
  );
  const title = `Sort by ${typeof label === "string" ? label.toLowerCase() : "this column"}`;
  const content = (
    <>
      {label}
      <Icon
        className={cn(
          "size-3.5 shrink-0 transition-opacity",
          active ? "opacity-100" : "opacity-40 group-hover/sort:opacity-80 group-focus-visible/sort:opacity-80",
        )}
      />
    </>
  );

  return (
    <TableHead aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={className}>
      {mode.onSort ? (
        <button type="button" onClick={() => mode.onSort(next)} className={inner} title={title}>
          {content}
        </button>
      ) : (
        <NavLink href={sortHref(mode.pathname, mode.searchParams, next)} scroll={false} className={inner} title={title}>
          {content}
        </NavLink>
      )}
    </TableHead>
  );
}
