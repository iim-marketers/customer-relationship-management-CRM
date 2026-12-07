"use client";

import { CircleCheckIcon } from "lucide-react";
import { useState } from "react";
import { Field } from "@/components/crm/fields";
import { SubmitButton } from "@/components/submit-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { NETWORK_ERROR } from "@/lib/errors";

export function LeadForm({ publicId }: { publicId: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const action = `/api/v1/forms/${publicId}`;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const payload: Record<string, string> = Object.fromEntries(
      [...new FormData(e.currentTarget).entries()].filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );
    new URLSearchParams(window.location.search).forEach((value, key) => {
      if (key.toLowerCase().startsWith("utm_")) payload[key] = value;
    });
    try {
      const res = await fetch(action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
      if (res.ok && data?.ok) setDone(data.message ?? "Thanks! We'll be in touch soon.");
      else setError(data?.error ?? "Couldn't send your details. Please try again.");
    } catch {
      setError(NETWORK_ERROR);
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        <CircleCheckIcon className="size-10 text-primary" />
        <p className="text-sm">{done}</p>
      </div>
    );
  }

  return (
    <form action={action} method="POST" onSubmit={submit} onChange={() => error && setError(null)} className="grid gap-4">
      <Field label="Name" htmlFor="lf-name" required>
        <Input id="lf-name" name="name" autoComplete="name" required maxLength={120} />
      </Field>
      <Field label="Phone" htmlFor="lf-phone" required>
        <Input id="lf-phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" required maxLength={30} />
      </Field>
      <Field label="Email (optional)" htmlFor="lf-email">
        <Input id="lf-email" name="email" type="email" autoComplete="email" maxLength={200} />
      </Field>
      <Field label="Message (optional)" htmlFor="lf-message">
        <Textarea id="lf-message" name="message" rows={3} maxLength={2000} />
      </Field>
      <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 opacity-0" />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <SubmitButton pending={pending} pendingText="Sending…">Send</SubmitButton>
    </form>
  );
}
