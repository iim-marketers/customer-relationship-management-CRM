"use client";

import { ArrowDownIcon, ArrowUpIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { ColorBadge } from "@/components/crm/badges";
import { Field, SelectField, TextField } from "@/components/crm/fields";
import { EmptyState } from "@/components/crm/panel";
import { SortableHead } from "@/components/crm/sortable-head";
import { TablePagination } from "@/components/crm/table-pagination";
import { useTableState } from "@/components/crm/use-table-state";
import { onSubmitForm, useAction } from "@/components/crm/use-action";
import { SubmitButton } from "@/components/submit-button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteMasterRecord, moveStage, saveMasterRecord, setMasterActive } from "./actions";
import { MASTER_TABLES, type MasterTable } from "./master-config";

export type MasterRow = { id: string } & Record<string, unknown>;

function RecordDialog({
  slug,
  table,
  row,
  trigger,
}: {
  slug: string;
  table: MasterTable;
  row?: MasterRow;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  const config = MASTER_TABLES[table];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {row ? "Edit" : "Add"} {config.singular}
          </DialogTitle>
          <DialogDescription>{config.description}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={onSubmitForm((fd) => run(() => saveMasterRecord(slug, table, row?.id ?? null, fd), () => setOpen(false)))}
          className="grid gap-4"
        >
          {config.fields.map((f) => {
            const value = row?.[f.name];
            if (f.type === "switch") {
              return (
                <label key={f.name} className="flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm">
                  {f.label}
                  <Switch name={f.name} defaultChecked={row ? Boolean(value) : true} />
                </label>
              );
            }
            if (f.type === "color") {
              return (
                <Field key={f.name} label={f.label} htmlFor={`m-${f.name}`} required>
                  <input
                    id={`m-${f.name}`}
                    name={f.name}
                    type="color"
                    defaultValue={(value as string) ?? "#0f766e"}
                    className="h-9 w-20 cursor-pointer rounded-lg border bg-transparent p-1"
                  />
                </Field>
              );
            }
            if (f.type === "select") {
              return (
                <SelectField
                  key={f.name}
                  label={f.label}
                  name={f.name}
                  options={f.options ?? []}
                  defaultValue={(value as string) ?? f.options?.[0]?.value}
                  required
                />
              );
            }
            return (
              <TextField
                key={f.name}
                label={f.label}
                name={f.name}
                required={f.required}
                placeholder={f.placeholder}
                defaultValue={(value as string) ?? ""}
              />
            );
          })}
          <SubmitButton pending={pending} pendingText={row ? "Saving…" : "Adding…"}>{row ? "Save" : "Add"}</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MasterList({ slug, table, rows, isAdmin }: { slug: string; table: MasterTable; rows: MasterRow[]; isAdmin: boolean }) {
  const config = MASTER_TABLES[table];
  const { pending, run } = useAction();
  const columns = useMemo(() => config.fields.filter((f) => "column" in f && f.column), [config]);
  const hasActive = config.fields.some((f) => f.name === "is_active");
  const isStages = table === "lead_stages";
  const sorters = useMemo(
    () =>
      Object.fromEntries([
        ...columns.map((c) => [
          c.name,
          (row: MasterRow) => (c.type === "select" ? (c.options?.find((o) => o.value === row[c.name])?.label ?? row[c.name]) : row[c.name]),
        ]),
        ["is_active", (row: MasterRow) => Boolean(row.is_active)],
      ]),
    [columns],
  );
  const view = useTableState(rows, { sorters: isStages ? {} : sorters });
  const sortProps = { sort: view.sort, onSort: view.onSort };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">{config.description}</p>
        {isAdmin && (
          <RecordDialog
            slug={slug}
            table={table}
            trigger={
              <Button size="sm">
                <PlusIcon /> Add {config.singular}
              </Button>
            }
          />
        )}
      </div>

      {rows.length === 0 ? (
        <EmptyState>No {config.title.toLowerCase()} yet.</EmptyState>
      ) : (
        <div className="overflow-hidden rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                {isStages && <TableHead className="w-24">Order</TableHead>}
                {columns.map((c) =>
                  isStages ? <TableHead key={c.name}>{c.label}</TableHead> : <SortableHead key={c.name} label={c.label} sortKey={c.name} {...sortProps} />,
                )}
                {hasActive && <SortableHead label="Active" sortKey="is_active" className="w-24" {...sortProps} />}
                {isAdmin && <TableHead className="w-24 text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {view.rows.map((row, idx) => {
                const i = view.offset + idx;
                return (
                <TableRow key={row.id}>
                  {isStages && (
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <span className="w-5 text-xs text-muted-foreground tabular-nums">{i + 1}</span>
                        {isAdmin && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={pending || i === 0}
                              aria-label="Move up"
                              onClick={() => run(() => moveStage(slug, row.id, "up"))}
                            >
                              <ArrowUpIcon />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-xs"
                              disabled={pending || i === rows.length - 1}
                              aria-label="Move down"
                              onClick={() => run(() => moveStage(slug, row.id, "down"))}
                            >
                              <ArrowDownIcon />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  )}
                  {columns.map((c) => (
                    <TableCell key={c.name} className={c.name === "name" ? "font-medium" : "text-muted-foreground"}>
                      {isStages && c.name === "name" ? (
                        <ColorBadge color={String(row.color ?? "#0f766e")}>{String(row.name)}</ColorBadge>
                      ) : c.type === "select" ? (
                        (c.options?.find((o) => o.value === row[c.name])?.label ?? String(row[c.name] ?? "—"))
                      ) : (
                        String(row[c.name] ?? "—") || "—"
                      )}
                    </TableCell>
                  ))}
                  {hasActive && (
                    <TableCell>
                      <Switch
                        checked={Boolean(row.is_active)}
                        disabled={!isAdmin || pending}
                        onCheckedChange={(v) => run(() => setMasterActive(slug, table, row.id, v))}
                        aria-label="Active"
                      />
                    </TableCell>
                  )}
                  {isAdmin && (
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <RecordDialog
                          slug={slug}
                          table={table}
                          row={row}
                          trigger={
                            <Button variant="outline" size="icon-sm" aria-label="Edit">
                              <PencilIcon />
                            </Button>
                          }
                        />
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="outline" size="icon-sm" aria-label="Delete">
                              <Trash2Icon />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete “{String(row.name)}”?</AlertDialogTitle>
                              <AlertDialogDescription>
                                {isStages
                                  ? "Stages that still contain leads can't be deleted."
                                  : `Records using this ${config.singular} will keep working but show it as not set.`}
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction variant="destructive" onClick={() => run(() => deleteMasterRecord(slug, table, row.id))}>
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {rows.length > 10 && (
            <TablePagination {...view.pagination} sizes={[10, 25, 50]} noun={config.title.toLowerCase()} />
          )}
        </div>
      )}
    </div>
  );
}
