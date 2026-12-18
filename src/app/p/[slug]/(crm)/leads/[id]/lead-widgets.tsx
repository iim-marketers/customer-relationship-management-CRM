"use client";

import { ArrowRightLeftIcon, CheckIcon, Trash2Icon, UserCheckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addLeadNote, convertLead, deleteLead, deleteRepeatEnquiry, deleteTask, logRepeatEnquiry, setFollowUp, toggleTask } from "@/app/p/[slug]/(crm)/actions";
import { toOptions } from "@/components/crm/fields";
import { DateTimePicker } from "@/components/crm/date-time-picker";
import { useAction } from "@/components/crm/use-action";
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
import { PendingButton } from "@/components/submit-button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export function FollowUpEditor({ slug, leadId, value, tz }: { slug: string; leadId: string; value: string; tz: string }) {
  const { pending, run } = useAction();
  const [wall, setWall] = useState(value);
  const dirty = wall !== value;
  return (
    <div className="flex gap-2">
      <DateTimePicker value={wall} onChange={setWall} tz={tz} placeholder="No follow-up scheduled" className="min-w-0 flex-1" />
      {dirty && (
        <PendingButton pending={pending} pendingText={wall ? "Saving…" : "Clearing…"} onClick={() => run(() => setFollowUp(slug, leadId, wall || null))}>
          {wall ? "Save" : "Clear"}
        </PendingButton>
      )}
    </div>
  );
}

type SourceOption = { id: string; name: string; is_active?: boolean };

export function NoteComposer({
  slug,
  leadId,
  enquiry,
}: {
  slug: string;
  leadId: string;
  enquiry?: { sources: SourceOption[]; sourceId: string | null };
}) {
  const { pending, run } = useAction();
  const [body, setBody] = useState("");
  const [mode, setMode] = useState<"note" | "enquiry">("note");
  const [sourceId, setSourceId] = useState(enquiry?.sourceId ?? "");
  const isEnquiry = mode === "enquiry" && enquiry;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => (isEnquiry ? logRepeatEnquiry(slug, leadId, body, sourceId || null) : addLeadNote(slug, leadId, body)),
          () => {
            setBody("");
            setMode("note");
          },
        );
      }}
      className="rounded-lg border bg-card focus-within:ring-2 focus-within:ring-ring/40"
    >
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={2}
        maxLength={2000}
        placeholder={isEnquiry ? "What did they ask about this time? (optional)" : "Write a note…"}
        className="resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      <div className="flex flex-wrap items-center gap-2 px-2 pb-2">
        {enquiry && (
          <div role="radiogroup" aria-label="Entry type" className="flex rounded-md bg-muted p-0.5 text-xs font-medium">
            {(["note", "enquiry"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={cn(
                  "rounded px-2.5 py-1 capitalize text-muted-foreground transition-colors hover:text-foreground",
                  mode === m && "bg-background text-foreground shadow-xs",
                )}
              >
                {m}
              </button>
            ))}
          </div>
        )}
        {isEnquiry && (
          <Select value={sourceId || "none"} onValueChange={(v) => setSourceId(v === "none" ? "" : v)}>
            <SelectTrigger size="sm" aria-label="Source" className="w-40 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Source not set</SelectItem>
              {toOptions(enquiry.sources, enquiry.sourceId).map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <PendingButton
          type="submit"
          size="sm"
          pending={pending}
          pendingText={<span className="mt-0.5">{isEnquiry ? "Logging enquiry…" : "Adding note…"}</span>}
          disabled={!isEnquiry && !body.trim()}
          className="ml-auto dark:disabled:bg-muted dark:disabled:text-muted-foreground dark:disabled:opacity-100"
        >
          <span className="mt-0.5">{isEnquiry ? "Log enquiry" : "Add note"}</span>
        </PendingButton>
      </div>
    </form>
  );
}

export function ConvertButton({ slug, leadId, label }: { slug: string; leadId: string; label: string }) {
  const { pending, run } = useAction();
  const router = useRouter();
  return (
    <PendingButton
      pending={pending}
      pendingText="Converting…"
      onClick={() =>
        run(
          () => convertLead(slug, leadId),
          (r) => r.data && router.push(`/p/${slug}/customers/${r.data.contactId}`),
        )
      }
    >
      <UserCheckIcon /> Convert to {label}
    </PendingButton>
  );
}

export function ContactLink({ href, label }: { href: string; label: string }) {
  return (
    <Button variant="outline" asChild>
      <Link href={href}>
        <ArrowRightLeftIcon /> View {label}
      </Link>
    </Button>
  );
}

export function DeleteLeadButton({ slug, leadId, name }: { slug: string; leadId: string; name: string }) {
  const { pending, run } = useAction();
  const router = useRouter();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Delete lead" disabled={pending} className="text-muted-foreground hover:text-destructive">
          <Trash2Icon />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
          <AlertDialogDescription>This removes the lead, its tasks and activity history. Its appointments move to the converted contact if there is one, otherwise they&apos;re deleted too. It can&apos;t be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => run(() => deleteLead(slug, leadId), () => router.push(`/p/${slug}/leads`))}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DeleteTaskButton({ slug, taskId, title }: { slug: string; taskId: string; title: string }) {
  const { pending, run } = useAction();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Delete task ${title}`}
          disabled={pending}
          className="shrink-0 text-muted-foreground hover:text-destructive"
        >
          <Trash2Icon />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this task?</AlertDialogTitle>
          <AlertDialogDescription>&ldquo;{title}&rdquo; will be removed. It can&apos;t be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => run(() => deleteTask(slug, taskId))}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function DeleteEnquiryButton({ slug, activityId }: { slug: string; activityId: string }) {
  const { pending, run } = useAction();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Delete repeat enquiry"
          disabled={pending}
          className="size-6 shrink-0 text-muted-foreground hover:text-destructive"
        >
          <Trash2Icon />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this repeat enquiry?</AlertDialogTitle>
          <AlertDialogDescription>It&apos;s removed from the timeline and the lead&apos;s enquiry count goes down by one. It can&apos;t be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => run(() => deleteRepeatEnquiry(slug, activityId))}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function TaskCheck({ slug, taskId, done }: { slug: string; taskId: string; done: boolean }) {
  const { pending, run } = useAction();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => toggleTask(slug, taskId, !done))}
      aria-label={done ? "Mark as not done" : "Mark as done"}
      className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full border transition hover:border-primary disabled:opacity-50",
        done ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
      )}
    >
      {done && <CheckIcon className="size-3" />}
    </button>
  );
}
