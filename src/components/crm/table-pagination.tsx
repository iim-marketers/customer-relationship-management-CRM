"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";
import { isPlainClick, useNavTransition } from "@/components/crm/nav-transition";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, pageList } from "@/lib/pagination";
import { cn } from "@/lib/utils";

const num = (n: number) => n.toLocaleString("en-IN");
const STICKY_OFFSET = 56;

function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}

function scrollToTable(pager: HTMLElement | null) {
  const table = (pager?.previousElementSibling ?? pager?.parentElement) as HTMLElement | null | undefined;
  if (!table) return;
  const container = scrollParent(table);
  const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const top = table.getBoundingClientRect().top;
  if (container) {
    const offset = top - container.getBoundingClientRect().top;
    if (offset < 0) container.scrollTo({ top: container.scrollTop + offset - 8, behavior });
  } else if (top < STICKY_OFFSET) {
    window.scrollTo({ top: window.scrollY + top - STICKY_OFFSET, behavior });
  }
}

type Common = {
  page: number;
  size: number;
  total: number;
  noun?: string;
  sizes?: readonly number[];
  defaultSize?: number;
  className?: string;
};
type UrlMode = { pathname: string; searchParams: Record<string, string | undefined>; onPageChange?: never; onSizeChange?: never };
type StateMode = { onPageChange: (page: number) => void; onSizeChange: (size: number) => void; pathname?: never; searchParams?: never };

export function TablePagination({ page, size, total, noun = "results", sizes = PAGE_SIZES, defaultSize = DEFAULT_PAGE_SIZE, className, ...mode }: Common & (UrlMode | StateMode)) {
  const router = useRouter();
  const [pending, start] = useNavTransition();
  const rootRef = useRef<HTMLDivElement>(null);
  const pages = Math.max(1, Math.ceil(total / size));
  const current = Math.min(page, pages);
  const first = total === 0 ? 0 : (current - 1) * size + 1;
  const last = Math.min(total, current * size);

  const href = (patch: { page?: number; size?: number }) => {
    if (!mode.pathname) return undefined;
    const next = new URLSearchParams();
    Object.entries(mode.searchParams).forEach(([k, v]) => v && k !== "page" && k !== "size" && next.set(k, v));
    const nextSize = patch.size ?? size;
    const nextPage = patch.page ?? current;
    if (nextSize !== defaultSize) next.set("size", String(nextSize));
    if (nextPage > 1) next.set("page", String(nextPage));
    return `${mode.pathname}${next.size ? `?${next}` : ""}`;
  };

  const goTo = (p: number) => {
    const target = href({ page: p });
    return {
      href: target,
      scroll: false,
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        if (mode.onPageChange) mode.onPageChange(p);
        else if (target && isPlainClick(e)) {
          e.preventDefault();
          start(() => router.push(target, { scroll: false }));
        } else return;
        scrollToTable(rootRef.current);
      },
    };
  };

  const changeSize = (s: number) => {
    scrollToTable(rootRef.current);
    if (mode.onSizeChange) mode.onSizeChange(s);
    else start(() => router.push(href({ size: s, page: 1 })!, { scroll: false }));
  };

  if (total <= Math.min(...sizes)) return null;

  return (
    <div
      ref={rootRef}
      className={cn(
        "flex flex-col gap-3 border-t px-4 py-2.5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between",
        pending && "opacity-70",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-4 sm:justify-start">
        <span className="tabular-nums">
          Showing <span className="font-medium text-foreground">{num(first)}–{num(last)}</span> of{" "}
          <span className="font-medium text-foreground">{num(total)}</span> {noun}
        </span>
        <div className="flex items-center gap-2">
          <span className="hidden whitespace-nowrap md:inline">Rows per page</span>
          <Select value={String(size)} onValueChange={(v) => changeSize(Number(v))}>
            <SelectTrigger size="sm" className="w-[4.5rem] bg-background" aria-label="Rows per page">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {sizes.map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <Pagination className="mx-0 w-auto justify-end">
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious {...goTo(current - 1)} disabled={current <= 1} />
          </PaginationItem>
          {pageList(current, pages).map((p, i) =>
            p === "gap" ? (
              <PaginationItem key={`gap-${i}`} className="hidden sm:block">
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={p} className={cn(p !== current && "hidden sm:block")}>
                <PaginationLink {...goTo(p)} isActive={p === current}>
                  {p}
                </PaginationLink>
              </PaginationItem>
            ),
          )}
          <PaginationItem>
            <PaginationNext {...goTo(current + 1)} disabled={current >= pages} />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  );
}
