import { CircleCheckIcon } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DEFAULT_FORM_SUCCESS, loadPublicForm } from "@/lib/integrations";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "Thank you", robots: { index: false, follow: false } };

export default function ThanksPage({ params }: Props) {
  return (
    <main className="flex min-h-svh items-center justify-center px-4 py-10">
      <Suspense>
        <Thanks params={params} />
      </Suspense>
    </main>
  );
}

async function Thanks({ params }: Props) {
  const { id } = await params;
  const form = await loadPublicForm(id);
  if (!form) notFound();
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-lg border bg-card p-8 text-center shadow-xl shadow-black/10">
      <CircleCheckIcon className="size-10 text-primary" />
      <h1 className="text-lg font-semibold">{form.project.name}</h1>
      <p className="text-sm text-muted-foreground">{form.successMessage || DEFAULT_FORM_SUCCESS}</p>
    </div>
  );
}
