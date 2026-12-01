export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 10;

export function pageWindow(
  sp: { page?: string; size?: string },
  defaultSize: number = DEFAULT_PAGE_SIZE,
) {
  const requested = Number.parseInt(sp.size ?? "", 10);
  const size = (PAGE_SIZES as readonly number[]).includes(requested)
    ? requested
    : defaultSize;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  return { page, size, from: (page - 1) * size, to: page * size - 1 };
}

export function pageList(page: number, pages: number): (number | "gap")[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const start = Math.max(2, Math.min(page - 1, pages - 4));
  const end = Math.min(pages - 1, Math.max(page + 1, 5));
  const head = start === 3 ? [2] : start > 3 ? ["gap" as const] : [];
  const tail =
    end === pages - 2 ? [pages - 1] : end < pages - 2 ? ["gap" as const] : [];
  return [
    1,
    ...head,
    ...Array.from({ length: end - start + 1 }, (_, i) => start + i),
    ...tail,
    pages,
  ];
}
