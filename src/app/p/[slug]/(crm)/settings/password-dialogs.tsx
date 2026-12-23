"use client";

import { KeyRoundIcon, SparklesIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  MatchHint,
  PasswordInput,
  PasswordStrength,
} from "@/components/auth-fields";
import { Field } from "@/components/crm/fields";
import { onSubmitForm, useAction } from "@/components/crm/use-action";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/lib/auth-rules";
import { changeOwnPassword, setMemberPassword } from "./actions";

const ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*";

function generatePassword(length = 14) {
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
}

function NewPasswordFields({
  password,
  confirm,
  onPassword,
  onConfirm,
  label = "New password",
}: {
  password: string;
  confirm: string;
  onPassword: (v: string) => void;
  onConfirm: (v: string) => void;
  label?: string;
}) {
  return (
    <>
      <Field label={label} htmlFor="password" required>
        <PasswordInput
          id="password"
          name="password"
          required
          minLength={PASSWORD_MIN}
          maxLength={PASSWORD_MAX}
          autoComplete="new-password"
          placeholder={`Min ${PASSWORD_MIN} characters`}
          className="h-9"
          value={password}
          onChange={(e) => onPassword(e.target.value)}
        />
        <PasswordStrength password={password} />
      </Field>
      <Field label="Confirm password" htmlFor="confirm_password" required>
        <PasswordInput
          id="confirm_password"
          name="confirm_password"
          required
          autoComplete="new-password"
          className="h-9"
          value={confirm}
          onChange={(e) => onConfirm(e.target.value)}
        />
        <MatchHint password={password} confirm={confirm} />
      </Field>
    </>
  );
}

export function SetPasswordDialog({
  slug,
  member,
}: {
  slug: string;
  member: { user_id: string; name: string; email: string | null };
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const { pending, run } = useAction();

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setPassword("");
      setConfirm("");
    }
  };

  const generate = async () => {
    const pw = generatePassword();
    setPassword(pw);
    setConfirm(pw);
    try {
      await navigator.clipboard.writeText(pw);
      toast.success("Password generated and copied to clipboard");
    } catch {
      toast.success("Password generated. Use the eye icon to view it.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Set password"
          title="Set password"
        >
          <KeyRoundIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set a new password for {member.name}</DialogTitle>
          <DialogDescription>
            Their current password stops working right away. Share the new one
            with them privately.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={onSubmitForm((fd) =>
            run(
              () => setMemberPassword(slug, member.user_id, fd),
              () => onOpenChange(false),
            ),
          )}
          className="grid gap-4"
        >
          <NewPasswordFields
            password={password}
            confirm={confirm}
            onPassword={setPassword}
            onConfirm={setConfirm}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={generate}>
              <SparklesIcon /> Generate password
            </Button>
            <SubmitButton pending={pending} pendingText="Saving…">
              Set password
            </SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ChangePasswordDialog({
  slug,
  open,
  onOpenChange,
}: {
  slug: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const { pending, run } = useAction();

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setPassword("");
      setConfirm("");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change your password</DialogTitle>
          <DialogDescription>
            Enter your current password, then choose a new one. You&apos;ll stay
            signed in on this device.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={onSubmitForm((fd) =>
            run(
              () => changeOwnPassword(slug, fd),
              () => handleOpenChange(false),
            ),
          )}
          className="grid gap-4"
        >
          <Field label="Current password" htmlFor="current_password" required>
            <PasswordInput
              id="current_password"
              name="current_password"
              required
              autoComplete="current-password"
              className="h-9"
            />
          </Field>
          <NewPasswordFields
            password={password}
            confirm={confirm}
            onPassword={setPassword}
            onConfirm={setConfirm}
          />
          <SubmitButton pending={pending} pendingText="Saving…">
            Change password
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ChangeOwnPasswordButton({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Change your password"
        title="Change your password"
        onClick={() => setOpen(true)}
      >
        <KeyRoundIcon />
      </Button>
      <ChangePasswordDialog slug={slug} open={open} onOpenChange={setOpen} />
    </>
  );
}
