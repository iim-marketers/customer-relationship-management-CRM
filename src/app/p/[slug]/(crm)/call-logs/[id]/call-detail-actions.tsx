"use client";

import { Trash2Icon, UserPlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { createLeadFromCall, deleteCallLog } from "@/app/p/[slug]/(crm)/actions";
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
import { PendingButton } from "@/components/submit-button";

export function CreateLeadFromCallButton({ slug, callId }: { slug: string; callId: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <PendingButton
      variant="outline"
      pending={pending}
      pendingText="Creating lead…"
      onClick={() => run(() => createLeadFromCall(slug, callId), (r) => r.data?.id && router.push(`/p/${slug}/leads/${r.data.id}`))}
    >
      <UserPlusIcon /> Create lead
    </PendingButton>
  );
}

export function DeleteCallButton({ slug, callId, nextHref }: { slug: string; callId: string; nextHref: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <PendingButton variant="destructive" pending={pending} pendingText="Deleting…">
          <Trash2Icon /> Delete
        </PendingButton>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this call entry?</AlertDialogTitle>
          <AlertDialogDescription>Only this call is removed. Other calls with this number stay. This can&apos;t be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => run(() => deleteCallLog(slug, callId), () => router.replace(nextHref))}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
