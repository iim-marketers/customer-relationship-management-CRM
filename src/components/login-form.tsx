"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, type AuthState } from "@/app/(auth)/actions";
import { FormAlert, PasswordInput, useFormError } from "@/components/auth-fields";
import { SubmitButton } from "@/components/submit-button";
import { guardAction } from "@/lib/guard-action";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [state, action, signingIn] = useActionState<AuthState, FormData>(
    guardAction(
      async (prev, formData) => {
        const result = await signIn(prev, formData);
        const to = result?.redirectTo;
        if (to) startNavigation(() => router.replace(to));
        return result;
      },
      (_, error) => ({ error }),
    ),
    undefined,
  );
  const [identifier, setIdentifier] = useState("");
  const formError = useFormError(state, state?.error ?? params.get("error"));

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      <div className="space-y-2">
        <Label htmlFor="identifier" required>Email or username</Label>
        <Input
          id="identifier"
          name="identifier"
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            formError.clear();
          }}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Enter email or username"
          required
          className="h-11"
        />
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password" required>Password</Label>
          <Link
            href="/forgot-password"
            className="text-sm font-medium text-primary hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          placeholder="Enter password"
          onChange={formError.clear}
          required
        />
      </div>
      <FormAlert>{formError.error}</FormAlert>
      <SubmitButton pending={signingIn || navigating} pendingText={navigating ? "Opening your CRM…" : "Signing in…"} className="h-11 w-full bg-gradient-to-r from-primary/80 to-primary text-base font-semibold shadow-lg shadow-primary/20">
        Sign in
      </SubmitButton>
    </form>
  );
}
