"use client";

import { Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { deleteContact } from "@/app/p/[slug]/(crm)/actions";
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

export function DeleteContactButton({ slug, contactId, name }: { slug: string; contactId: string; name: string }) {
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
          <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Appointments booked only for this record are deleted. Calls, and appointments that also belong to a lead, are kept but unlinked. Leads that converted into this record stay in the pipeline.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => run(() => deleteContact(slug, contactId), () => router.push(`/p/${slug}/customers`))}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
