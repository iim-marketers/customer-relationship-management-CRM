"use client";

import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  CircleDashedIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  InfoIcon,
  Loader2Icon,
  PartyPopperIcon,
  RefreshCwIcon,
  RepeatIcon,
  UploadIcon,
  XCircleIcon,
} from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { importLeads } from "@/app/p/[slug]/(crm)/actions";
import { Field } from "@/components/crm/fields";
import { SortableHead } from "@/components/crm/sortable-head";
import { TablePagination } from "@/components/crm/table-pagination";
import { useTableState } from "@/components/crm/use-table-state";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NETWORK_ERROR } from "@/lib/errors";
import {
  type Cell,
  DEFAULT_FOLLOW_UP_TIME,
  EMAIL_RE,
  IMPORT_BATCH_SIZE,
  IMPORT_FIELDS,
  type ImportFieldKey,
  type ImportLeadRow,
  type ImportLeadsResult,
  MAX_IMPORT_ROWS,
  autoMap,
  cellText,
  isBlankRow,
  parseCsv,
  parseFollowUp,
  phoneKey,
  phoneText,
} from "@/lib/lead-import";
import { RequiredMark } from "@/components/ui/label";
import type { ClientLookups } from "@/lib/project";
import { cn } from "@/lib/utils";

const TEMPLATE_URL = "/templates/lead-import-template.xlsx";

type Sheet = {
  fileName: string;
  headers: string[];
  rows: { row: number; cells: Cell[] }[];
};
type Issue = { row: number; message: string; skipped: boolean };
type Step = "pick" | "map" | "import" | "done";

async function readSpreadsheet(file: File): Promise<Cell[][]> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "csv" || ext === "txt") return parseCsv(await file.text());
  if (ext === "xlsx") {
    const { readSheet } = await import("read-excel-file/browser");
    return readSheet<string>(file, { parseNumber: (s) => s });
  }
  if (ext === "xls")
    throw new Error(
      "Old .xls files aren't supported. In Excel, use File → Save As → Excel Workbook (.xlsx), then upload that.",
    );
  throw new Error("Upload an Excel (.xlsx) or CSV file.");
}

const columnLetter = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
    s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

function downloadTemplate() {
  const a = document.createElement("a");
  a.href = TEMPLATE_URL;
  a.download = "lead-import-template.xlsx";
  a.click();
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

export function LeadImportDialog({
  slug,
  lookups,
  defaultStageId,
  trigger,
}: {
  slug: string;
  lookups: ClientLookups;
  defaultStageId?: string;
  trigger: React.ReactNode;
}) {
  const firstOpenStage =
    lookups.stages.find((s) => s.kind === "open") ?? lookups.stages[0];
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("pick");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<
    Partial<Record<ImportFieldKey, number>>
  >({});
  const [defaults, setDefaults] = useState({
    stage: defaultStageId ?? firstOpenStage?.id ?? "",
    source: "none",
    assigned: "none",
  });
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<
    (ImportLeadsResult & { error?: string }) | null
  >(null);
  const [retryRows, setRetryRows] = useState<ImportLeadRow[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setStep("pick");
    setSheet(null);
    setMapping({});
    setResult(null);
    setRetryRows([]);
    setProgress({ done: 0, total: 0 });
  };

  const onOpenChange = (next: boolean) => {
    if (!next && step === "import") return;
    setOpen(next);
    if (!next) reset();
  };

  const loadFile = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    try {
      const data = await readSpreadsheet(file);
      const headerAt = data.findIndex((r) => !isBlankRow(r));
      if (headerAt === -1) throw new Error("This file is empty.");
      const headers = data[headerAt].map((c) => cellText(c) ?? "");
      const rows = data
        .map((cells, i) => ({ row: i + 1, cells }))
        .slice(headerAt + 1)
        .filter((r) => !isBlankRow(r.cells));
      if (rows.length === 0)
        throw new Error("No lead rows found below the header row.");
      if (rows.length > MAX_IMPORT_ROWS) {
        throw new Error(
          `This file has ${rows.length.toLocaleString("en-IN")} rows. Import up to ${MAX_IMPORT_ROWS.toLocaleString("en-IN")} at a time by splitting it into smaller files.`,
        );
      }
      setSheet({ fileName: file.name, headers, rows });
      const auto = autoMap(headers);
      if (!lookups.multiBranch) delete auto.branch;
      setMapping(auto);
      setStep("map");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't read this file.");
    } finally {
      setReading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const prepared = useMemo(() => {
    const ready: ImportLeadRow[] = [];
    const issues: Issue[] = [];
    if (!sheet) return { ready, issues };

    const stages = new Map(lookups.stages.map((s) => [norm(s.name), s.id]));
    const attempting = stages.get("attempting contact");
    if (attempting)
      for (const alias of ["follow-up", "follow up", "followup"])
        if (!stages.has(alias)) stages.set(alias, attempting);
    const branches = new Map(lookups.branches.map((b) => [norm(b.name), b.id]));
    const members = new Map<string, string>();
    for (const m of lookups.members) {
      members.set(norm(m.name), m.id);
      if (m.email) members.set(norm(m.email), m.id);
    }
    const defaultSource =
      lookups.sources.find((s) => s.id === defaults.source)?.name ?? null;
    const defaultAssignee =
      defaults.assigned === "none" ? null : defaults.assigned;

    for (const { row, cells } of sheet.rows) {
      const get = (k: ImportFieldKey) =>
        mapping[k] === undefined ? null : cells[mapping[k]!];
      const warn = (message: string) =>
        issues.push({ row, message, skipped: false });

      const name = cellText(get("name"));
      const phone = phoneText(get("phone"));
      if (!name && !phoneKey(phone)) {
        issues.push({ row, message: "No name or phone number", skipped: true });
        continue;
      }

      let email = cellText(get("email"));
      if (email && !EMAIL_RE.test(email)) {
        warn(`Email “${email}” isn't valid, left blank`);
        email = null;
      }

      let stageId = defaults.stage || null;
      const stageText = cellText(get("stage"));
      if (stageText) {
        const id = stages.get(norm(stageText));
        if (id) stageId = id;
        else warn(`Stage “${stageText}” doesn't exist, used the default stage`);
      }

      let branchId: string | null = lookups.soleBranchId;
      const branchText = lookups.multiBranch ? cellText(get("branch")) : null;
      if (branchText) {
        branchId = branches.get(norm(branchText)) ?? null;
        if (!branchId) warn(`Branch “${branchText}” doesn't exist, left blank`);
      }

      let assignedTo = defaultAssignee;
      const assignedText = cellText(get("assigned"));
      if (assignedText) {
        const id = members.get(norm(assignedText));
        if (id) assignedTo = id;
        else warn(`Team member “${assignedText}” not found, used the default`);
      }

      const followRaw = get("follow_up");
      let followUp = parseFollowUp(followRaw);
      if (followUp === undefined) {
        warn(
          `Couldn't read follow-up date “${cellText(followRaw)}”, left blank`,
        );
        followUp = null;
      }

      ready.push({
        row,
        name,
        phone,
        email,
        source: cellText(get("source")) ?? defaultSource,
        service: cellText(get("service")),
        branch_id: branchId,
        stage_id: stageId,
        assigned_to: assignedTo,
        follow_up_at: followUp,
        notes: cellText(get("notes")),
      });
    }
    return { ready, issues };
  }, [sheet, mapping, defaults, lookups]);

  const runImport = async (
    rows: ImportLeadRow[],
    previous?: ImportLeadsResult,
  ) => {
    if (!sheet) return;
    const total: ImportLeadsResult & { error?: string } = {
      created: previous?.created ?? 0,
      repeats: previous?.repeats ?? 0,
      failed: [],
    };
    let attempted = rows.length;
    setProgress({ done: 0, total: rows.length });
    setStep("import");
    for (let i = 0; i < rows.length; i += IMPORT_BATCH_SIZE) {
      const batch = rows.slice(i, i + IMPORT_BATCH_SIZE);
      let res: Awaited<ReturnType<typeof importLeads>>;
      try {
        res = await importLeads(slug, batch, sheet.fileName);
      } catch (e) {
        unstable_rethrow(e);
        res = { ok: false, error: NETWORK_ERROR };
      }
      if (!res.ok) {
        total.error = `${res.error} Stopped after ${i.toLocaleString("en-IN")} of ${rows.length.toLocaleString("en-IN")} rows.`;
        attempted = i;
        break;
      }
      total.created += res.data?.created ?? 0;
      total.repeats += res.data?.repeats ?? 0;
      total.failed.push(...(res.data?.failed ?? []));
      setProgress({ done: i + batch.length, total: rows.length });
    }
    const failedRows = new Set(total.failed.map((f) => f.row));
    setRetryRows([
      ...rows.slice(0, attempted).filter((r) => failedRows.has(r.row)),
      ...rows.slice(attempted),
    ]);
    setResult(total);
    setStep("done");
    if (total.error) toast.error(total.error);
    else
      toast.success(
        `Imported ${(total.created + total.repeats).toLocaleString("en-IN")} leads`,
      );
  };

  const skipped = prepared.issues.filter((i) => i.skipped).length;
  const warnings = prepared.issues.length - skipped;
  const mappedAny = mapping.name !== undefined || mapping.phone !== undefined;
  const matchedCount = Object.keys(mapping).length;
  const fields = lookups.multiBranch
    ? IMPORT_FIELDS
    : IMPORT_FIELDS.filter((f) => f.key !== "branch");
  const stageName = (id: string | null) =>
    lookups.stages.find((s) => s.id === id)?.name ?? "—";
  const samples = useMemo(
    () =>
      sheet
        ? sheet.headers.map(
            (_, i) =>
              sheet.rows
                .slice(0, 25)
                .map((r) => cellText(r.cells[i]))
                .find(Boolean) ?? null,
          )
        : [],
    [sheet],
  );
  const previewSorters = useMemo(
    () => ({
      row: (r: ImportLeadRow) => r.row,
      name: (r: ImportLeadRow) => r.name ?? r.phone,
      phone: (r: ImportLeadRow) => r.phone,
      source: (r: ImportLeadRow) => r.source,
      stage: (r: ImportLeadRow) =>
        lookups.stages.find((s) => s.id === r.stage_id)?.position,
      follow_up: (r: ImportLeadRow) => r.follow_up_at,
    }),
    [lookups.stages],
  );
  const preview = useTableState(prepared.ready, {
    sorters: previewSorters,
    pageSize: 5,
  });
  const previewSort = { sort: preview.sort, onSort: preview.onSort };
  const stepIndex = step === "pick" ? 0 : step === "map" ? 1 : 2;
  const percent = progress.total
    ? Math.round((progress.done / progress.total) * 100)
    : 0;
  const totalSkipped = skipped + (result?.failed.length ?? 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        className="flex max-h-[88svh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
        showCloseButton={step !== "import"}
        onInteractOutside={(e) => step === "import" && e.preventDefault()}
      >
        <DialogHeader className="gap-4 border-b px-5 pt-5 pb-4">
          <div className="space-y-1 pr-8">
            <DialogTitle className="text-base">Import leads</DialogTitle>
            <DialogDescription>
              {step === "pick" &&
                "Upload an Excel or CSV file with one lead per row."}
              {step === "map" &&
                "Check each field points at the right column, then import."}
              {step === "import" &&
                "Keep this window open until the import finishes."}
              {step === "done" &&
                (result?.error
                  ? "The import stopped before finishing."
                  : "All done. Your leads are in the pipeline.")}
            </DialogDescription>
          </div>
          <Stepper current={stepIndex} complete={step === "done"} />
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
          {step === "pick" && (
            <div className="space-y-5">
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  loadFile(e.dataTransfer.files[0]);
                }}
                className={cn(
                  "group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-14 text-center transition",
                  "hover:border-primary/50 hover:bg-primary/[0.03]",
                  dragging && "border-primary bg-primary/5",
                  reading && "pointer-events-none opacity-70",
                )}
              >
                <span
                  className={cn(
                    "grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary transition group-hover:scale-105",
                    dragging && "scale-110",
                  )}
                >
                  {reading ? (
                    <Loader2Icon className="size-6 animate-spin" />
                  ) : (
                    <FileSpreadsheetIcon className="size-6" />
                  )}
                </span>
                <div className="space-y-1">
                  <div className="text-sm font-semibold">
                    {reading
                      ? "Reading file…"
                      : dragging
                        ? "Drop to upload"
                        : "Drag & drop your file here"}
                  </div>
                  {!reading && (
                    <div className="text-sm text-muted-foreground">
                      or{" "}
                      <span className="font-medium text-primary underline-offset-4 group-hover:underline">
                        browse your computer
                      </span>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap justify-center gap-1.5 pt-1">
                  {[
                    ".xlsx",
                    ".csv",
                    `Up to ${MAX_IMPORT_ROWS.toLocaleString("en-IN")} rows`,
                  ].map((t) => (
                    <span
                      key={t}
                      className="rounded-full border bg-background px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                  className="sr-only"
                  disabled={reading}
                  onChange={(e) => loadFile(e.target.files?.[0])}
                />
              </label>

              <div className="rounded-xl border bg-muted/30 p-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <InfoIcon className="size-4 text-muted-foreground" />
                  Columns we recognise
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {fields.map((f) => (
                    <span
                      key={f.key}
                      className={cn(
                        "rounded-md border bg-background px-2 py-1 text-xs",
                        (f.key === "name" || f.key === "phone") &&
                          "border-primary/30 bg-primary/5 font-medium text-primary",
                      )}
                    >
                      {f.label}
                    </span>
                  ))}
                </div>
                <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <li>
                    The first row should hold column names. Each row needs a
                    Name or a Phone.
                  </li>
                  <li>
                    If a phone number already exists, it&apos;s logged as a
                    repeat enquiry instead of a duplicate lead.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {step === "map" && sheet && (
            <div className="space-y-6">
              <div className="flex items-center gap-3 rounded-xl border px-4 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-success/10 text-success">
                  <FileSpreadsheetIcon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">
                    {sheet.fileName}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {sheet.rows.length.toLocaleString("en-IN")}{" "}
                    {sheet.rows.length === 1 ? "row" : "rows"} ·{" "}
                    {sheet.headers.length} columns
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={reset}>
                  <RefreshCwIcon /> Change file
                </Button>
              </div>

              <section className="space-y-3">
                <SectionTitle
                  title="Match columns"
                  aside={`${matchedCount} of ${fields.length} matched`}
                />
                <div className="divide-y overflow-hidden rounded-xl border">
                  {fields.map((f) => {
                    const col = mapping[f.key];
                    const matched = col !== undefined;
                    const sample = matched ? samples[col] : null;
                    const required = f.key === "name" || f.key === "phone";
                    return (
                      <div
                        key={f.key}
                        className="grid items-center gap-x-3 gap-y-1.5 px-4 py-2.5 sm:grid-cols-[10rem_1rem_minmax(0,1fr)]"
                      >
                        <div className="flex items-center gap-2 text-sm font-medium">
                          {matched ? (
                            <CheckCircle2Icon className="size-4 shrink-0 text-success" />
                          ) : (
                            <CircleDashedIcon className="size-4 shrink-0 text-muted-foreground/50" />
                          )}
                          <span>
                            {f.label}
                            {required && <RequiredMark className="ms-0.5" />}
                          </span>
                          {required && (
                            <span className="text-[10px] font-normal text-muted-foreground">
                              {f.key === "name" ? "or Phone" : "or Name"}
                            </span>
                          )}
                        </div>
                        <ArrowRightIcon className="hidden size-3.5 text-muted-foreground/60 sm:block" />
                        <div className="flex min-w-0 items-center gap-3">
                          <Select
                            value={matched ? String(col) : "none"}
                            onValueChange={(v) =>
                              setMapping((m) => {
                                const next = { ...m };
                                if (v === "none") delete next[f.key];
                                else next[f.key] = Number(v);
                                return next;
                              })
                            }
                          >
                            <SelectTrigger
                              className={cn(
                                "w-full sm:w-52 sm:shrink-0",
                                !matched && "text-muted-foreground",
                              )}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">
                                Don&apos;t import
                              </SelectItem>
                              {sheet.headers.map((h, i) => (
                                <SelectItem key={i} value={String(i)}>
                                  {h || `Column ${columnLetter(i)}`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <span className="hidden min-w-0 truncate text-xs text-muted-foreground sm:block">
                            {sample ? (
                              <>
                                e.g.{" "}
                                <span className="text-foreground/80">
                                  {sample}
                                </span>
                              </>
                            ) : matched ? (
                              "Empty column"
                            ) : null}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">
                  {lookups.multiBranch ? "Stage, branch and assignee are" : "Stage and assignee are"}{" "}
                  matched by name. New sources
                  and services are created automatically. Dates are read as
                  day/month/year; dates without a time are set to{" "}
                  {DEFAULT_FOLLOW_UP_TIME}.
                </p>
              </section>

              <section className="space-y-3">
                <SectionTitle title="Defaults for empty cells" />
                <div className="grid gap-3 rounded-xl border bg-muted/30 p-4 sm:grid-cols-3">
                  <Field label="Stage" required>
                    <Select
                      value={defaults.stage}
                      onValueChange={(v) =>
                        setDefaults((d) => ({ ...d, stage: v }))
                      }
                    >
                      <SelectTrigger className="w-full bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {lookups.stages.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Source">
                    <Select
                      value={defaults.source}
                      onValueChange={(v) =>
                        setDefaults((d) => ({ ...d, source: v }))
                      }
                    >
                      <SelectTrigger className="w-full bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Not set</SelectItem>
                        {lookups.sources
                          .filter((s) => s.is_active !== false)
                          .map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field label="Assigned to">
                    <Select
                      value={defaults.assigned}
                      onValueChange={(v) =>
                        setDefaults((d) => ({ ...d, assigned: v }))
                      }
                    >
                      <SelectTrigger className="w-full bg-background">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Unassigned</SelectItem>
                        {lookups.members.map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              </section>

              {mappedAny && prepared.ready.length > 0 && (
                <section className="space-y-3">
                  <SectionTitle
                    title="Preview"
                    aside={`${prepared.ready.length.toLocaleString("en-IN")} ready to import`}
                  />
                  <div className="overflow-hidden rounded-xl border">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/50 text-xs hover:bg-muted/50 [&>th]:font-medium [&>th]:text-muted-foreground">
                          <SortableHead label="#" sortKey="row" className="w-14" {...previewSort} />
                          <SortableHead label="Name" sortKey="name" {...previewSort} />
                          <SortableHead label="Phone" sortKey="phone" {...previewSort} />
                          <SortableHead label="Source" sortKey="source" {...previewSort} />
                          <SortableHead label="Stage" sortKey="stage" {...previewSort} />
                          <SortableHead label="Follow-up" sortKey="follow_up" {...previewSort} />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {preview.rows.map((r) => (
                          <TableRow key={r.row}>
                            <TableCell className="text-xs text-muted-foreground tabular-nums">
                              {r.row}
                            </TableCell>
                            <TableCell className="max-w-40 truncate font-medium">
                              {r.name ?? r.phone}
                            </TableCell>
                            <TableCell className="tabular-nums">
                              {r.phone ?? <Muted />}
                            </TableCell>
                            <TableCell className="max-w-32 truncate">
                              {r.source ?? <Muted />}
                            </TableCell>
                            <TableCell>
                              <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium">
                                {stageName(r.stage_id)}
                              </span>
                            </TableCell>
                            <TableCell className="tabular-nums">
                              {r.follow_up_at?.replace("T", " ") ?? <Muted />}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    <TablePagination
                      {...preview.pagination}
                      sizes={[5, 10, 25, 50]}
                      noun="leads"
                    />
                  </div>
                </section>
              )}

              {prepared.issues.length > 0 && (
                <IssueList
                  issues={prepared.issues}
                  skipped={skipped}
                  warnings={warnings}
                />
              )}
            </div>
          )}

          {step === "import" && (
            <div className="flex flex-col items-center gap-5 px-4 py-12 text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Loader2Icon className="size-6 animate-spin" />
              </span>
              <div className="space-y-1">
                <div className="text-2xl font-semibold tabular-nums">
                  {percent}%
                </div>
                <div className="text-sm text-muted-foreground tabular-nums">
                  {progress.done.toLocaleString("en-IN")} of{" "}
                  {progress.total.toLocaleString("en-IN")} leads imported
                </div>
              </div>
              <div className="h-2 w-full max-w-sm overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500"
                  style={{ width: `${Math.max(percent, 3)}%` }}
                />
              </div>
            </div>
          )}

          {step === "done" && result && (
            <div className="space-y-5">
              <div className="flex flex-col items-center gap-2 pt-2 text-center">
                <span
                  className={cn(
                    "grid size-14 place-items-center rounded-full",
                    result.error
                      ? "bg-destructive/10 text-destructive"
                      : "bg-success/10 text-success",
                  )}
                >
                  {result.error ? (
                    <AlertTriangleIcon className="size-7" />
                  ) : (
                    <PartyPopperIcon className="size-7" />
                  )}
                </span>
                <div className="text-base font-semibold">
                  {result.error
                    ? "Import stopped"
                    : `${(result.created + result.repeats).toLocaleString("en-IN")} leads imported`}
                </div>
                <div className="text-sm text-muted-foreground">
                  from {sheet?.fileName}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat
                  icon={CheckCircle2Icon}
                  tone="success"
                  label="New leads"
                  value={result.created}
                />
                <Stat
                  icon={RepeatIcon}
                  tone="primary"
                  label="Repeat enquiries"
                  value={result.repeats}
                  hint="Phone already existed"
                />
                <Stat
                  icon={XCircleIcon}
                  tone={totalSkipped ? "destructive" : "muted"}
                  label="Skipped"
                  value={totalSkipped}
                />
              </div>
              {result.error && (
                <p className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
                  {result.error}
                </p>
              )}
              {(prepared.issues.length > 0 || result.failed.length > 0) && (
                <IssueList
                  issues={[
                    ...prepared.issues,
                    ...result.failed.map((f) => ({
                      row: f.row,
                      message: f.error,
                      skipped: true,
                    })),
                  ].sort((a, b) => a.row - b.row)}
                  skipped={totalSkipped}
                  warnings={warnings}
                />
              )}
            </div>
          )}
        </div>

        {step !== "import" && (
          <div className="flex flex-col-reverse gap-2 border-t bg-muted/40 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted-foreground sm:text-sm">
              {step === "map" &&
                (mappedAny ? (
                  <>
                    <span className="font-semibold text-foreground">
                      {prepared.ready.length.toLocaleString("en-IN")}
                    </span>{" "}
                    ready
                    {skipped > 0 && (
                      <>
                        {" · "}
                        <span className="text-destructive">
                          {skipped.toLocaleString("en-IN")} will be skipped
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  "Match a Name or Phone column to continue."
                ))}
            </p>
            <div className="flex gap-2 sm:justify-end">
              {step === "pick" && (
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Cancel
                </Button>
              )}
              {step === "map" && (
                <>
                  <Button variant="outline" onClick={reset}>
                    <ArrowLeftIcon /> Back
                  </Button>
                  <Button
                    onClick={() => runImport(prepared.ready)}
                    disabled={!mappedAny || prepared.ready.length === 0}
                  >
                    <UploadIcon /> Import{" "}
                    {prepared.ready.length.toLocaleString("en-IN")}{" "}
                    {prepared.ready.length === 1 ? "lead" : "leads"}
                  </Button>
                </>
              )}
              {step === "done" && (
                <>
                  <Button variant="outline" onClick={reset}>
                    Import another file
                  </Button>
                  {retryRows.length > 0 && (
                    <Button
                      variant="outline"
                      onClick={() => runImport(retryRows, result ?? undefined)}
                    >
                      <RefreshCwIcon /> Retry{" "}
                      {retryRows.length.toLocaleString("en-IN")} failed{" "}
                      {retryRows.length === 1 ? "row" : "rows"}
                    </Button>
                  )}
                  <Button onClick={() => onOpenChange(false)}>Done</Button>
                </>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

const STEPS = ["Upload file", "Match columns", "Import"];

function Stepper({
  current,
  complete,
}: {
  current: number;
  complete: boolean;
}) {
  return (
    <ol className="flex items-center gap-2">
      {STEPS.map((label, i) => {
        const done = complete || i < current;
        const active = !complete && i === current;
        return (
          <li
            key={label}
            className={cn(
              "flex items-center gap-2",
              i < STEPS.length - 1 && "flex-1",
            )}
          >
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold transition-colors",
                done && "bg-primary text-primary-foreground",
                active && "bg-primary/10 text-primary ring-1 ring-primary",
                !done && !active && "bg-muted text-muted-foreground",
              )}
            >
              {done ? <CheckIcon className="size-3.5" /> : i + 1}
            </span>
            <span
              className={cn(
                "text-xs font-medium whitespace-nowrap",
                !done && !active && "text-muted-foreground",
                (done || active) && "text-foreground",
                !active && "hidden sm:inline",
              )}
            >
              {label}
            </span>
            {i < STEPS.length - 1 && (
              <span
                className={cn(
                  "h-px flex-1 transition-colors",
                  done ? "bg-primary" : "bg-border",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function SectionTitle({ title, aside }: { title: string; aside?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h3 className="text-sm font-semibold">{title}</h3>
      {aside && (
        <span className="text-xs text-muted-foreground tabular-nums">
          {aside}
        </span>
      )}
    </div>
  );
}

function Muted() {
  return <span className="text-muted-foreground/60">—</span>;
}

const STAT_TONES = {
  success: "bg-success/10 text-success",
  primary: "bg-primary/10 text-primary",
  destructive: "bg-destructive/10 text-destructive",
  muted: "bg-muted text-muted-foreground",
};

function Stat({
  icon: Icon,
  tone,
  label,
  value,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: keyof typeof STAT_TONES;
  label: string;
  value: number;
  hint?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border p-4">
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-lg",
          STAT_TONES[tone],
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <div className="text-xl leading-tight font-semibold tabular-nums">
          {value.toLocaleString("en-IN")}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {label}
          {hint && <span className="hidden lg:inline"> · {hint}</span>}
        </div>
      </div>
    </div>
  );
}

function IssueList({
  issues,
  skipped,
  warnings,
}: {
  issues: Issue[];
  skipped: number;
  warnings: number;
}) {
  return (
    <details
      className="group overflow-hidden rounded-xl border border-warning/40 bg-warning/5"
      open={issues.length <= 5}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium">
        <AlertTriangleIcon className="size-4 shrink-0 text-warning" />
        {[
          skipped > 0 &&
            `${skipped.toLocaleString("en-IN")} ${skipped === 1 ? "row" : "rows"} skipped`,
          warnings > 0 &&
            `${warnings.toLocaleString("en-IN")} ${warnings === 1 ? "value" : "values"} adjusted`,
        ]
          .filter(Boolean)
          .join(" · ")}
        <ChevronDownIcon className="ml-auto size-4 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <ul className="max-h-52 divide-y divide-warning/20 overflow-y-auto border-t border-warning/30 bg-background/60 text-sm">
        {issues.map((i, n) => (
          <li key={n} className="flex items-start gap-3 px-4 py-2">
            <span className="mt-px shrink-0 rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
              Row {i.row}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1",
                i.skipped ? "text-destructive" : "text-foreground/90",
              )}
            >
              {i.skipped && <span className="font-medium">Skipped: </span>}
              {i.message}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
