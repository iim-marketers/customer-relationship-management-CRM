"use client";

import { EmptyState } from "@/components/crm/panel";
import { SortableHead } from "@/components/crm/sortable-head";
import { TablePagination } from "@/components/crm/table-pagination";
import { useTableState } from "@/components/crm/use-table-state";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { percent } from "@/lib/utils";

export type BreakdownRow = { name: string; count: number; converted: number };

const SORTERS = {
  name: (r: BreakdownRow) => r.name,
  count: (r: BreakdownRow) => r.count,
  converted: (r: BreakdownRow) => r.converted,
  rate: (r: BreakdownRow) => (r.count ? r.converted / r.count : 0),
};

export function BreakdownTable({ rows, label, noun }: { rows: BreakdownRow[]; label: string; noun: string }) {
  const view = useTableState(rows, { sorters: SORTERS, defaultSort: { key: "count", dir: "desc" } });
  const sortProps = { sort: view.sort, onSort: view.onSort };

  if (rows.length === 0) return <EmptyState className="m-4">No data in this scope.</EmptyState>;
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow className="text-[11px] tracking-wider uppercase">
            <SortableHead label={label} sortKey="name" className="pl-4" {...sortProps} />
            <SortableHead label="Leads" sortKey="count" firstDir="desc" align="right" className="text-right" {...sortProps} />
            <SortableHead label="Converted" sortKey="converted" firstDir="desc" align="right" className="text-right" {...sortProps} />
            <SortableHead label="Conv. %" sortKey="rate" firstDir="desc" align="right" className="pr-4 text-right" {...sortProps} />
          </TableRow>
        </TableHeader>
        <TableBody>
          {view.rows.map((row) => (
            <TableRow key={row.name}>
              <TableCell className="max-w-56 truncate pl-4 font-medium">{row.name}</TableCell>
              <TableCell className="text-right tabular-nums">{row.count}</TableCell>
              <TableCell className="text-right tabular-nums">{row.converted}</TableCell>
              <TableCell className="pr-4 text-right tabular-nums">{percent(row.converted, row.count)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <TablePagination {...view.pagination} sizes={[10, 25, 50]} noun={noun} />
    </>
  );
}
