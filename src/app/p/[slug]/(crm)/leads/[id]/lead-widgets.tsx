"use client";

import { ArrowRightLeftIcon, CheckIcon, Trash2Icon, UserCheckIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { addLeadNote, convertLead, deleteLead, setFollowUp, toggleTask } from "@/app/p/[slug]/(crm)/actions";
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
        <Button disabled={pending} onClick={() => run(() => setFollowUp(slug, leadId, wall || null))}>
          {wall ? "Save" : "Clear"}
        </Button>
      )}
    </div>
  );
}

export function NoteComposer({ slug, leadId }: { slug: string; leadId: string }) {
  const { pending, run } = useAction();
  const [body, setBody] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addLeadNote(slug, leadId, body), () => setBody(""));
      }}
      className="rounded-lg border bg-card focus-within:ring-2 focus-within:ring-ring/40"
    >
      <Textarea
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={2}
        placeholder="Write a note…"
        className="resize-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
      />
      <div className="flex justify-end px-2 pb-2">
        <Button
          type="submit"
          size="sm"
          disabled={pending || !body.trim()}
          className="dark:disabled:bg-muted dark:disabled:text-muted-foreground dark:disabled:opacity-100"
        >
          <span className="mt-0.5">Add note</span>
        </Button>
      </div>
    </form>
  );
}

export function ConvertButton({ slug, leadId, label }: { slug: string; leadId: string; label: string }) {
  const { pending, run } = useAction();
  const router = useRouter();
  return (
    <Button
      disabled={pending}
      onClick={() =>
        run(
          () => convertLead(slug, leadId),
          (r) => r.data && router.push(`/p/${slug}/contacts/${r.data.contactId}`),
        )
      }
    >
      <UserCheckIcon /> Convert to {label}
    </Button>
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
