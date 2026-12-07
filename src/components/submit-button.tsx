"use client";

import { Loader2Icon } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

type PendingButtonProps = React.ComponentProps<typeof Button> & {
  pending?: boolean;
  pendingText?: React.ReactNode;
};

export function PendingButton({ children, pending = false, pendingText, disabled, ...props }: PendingButtonProps) {
  return (
    <Button disabled={pending || disabled} aria-busy={pending || undefined} {...props}>
      {pending && <Loader2Icon className="animate-spin" />}
      {pending && pendingText !== undefined ? pendingText : children}
    </Button>
  );
}

export function SubmitButton({ pending: pendingProp, ...props }: PendingButtonProps) {
  const { pending } = useFormStatus();
  return <PendingButton type="submit" pending={pendingProp ?? pending} {...props} />;
}
