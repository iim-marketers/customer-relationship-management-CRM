import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProjectLogo } from "@/components/crm/project-logo";
import { Skeleton } from "@/components/ui/skeleton";
import { loadPublicForm } from "@/lib/integrations";
import { cn } from "@/lib/utils";
import { LeadForm } from "./lead-form";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ embed?: string }>;
};

export const metadata: Metadata = { title: "Enquiry form", robots: { index: false, follow: false } };

export default function PublicFormPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <PublicForm params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PublicForm({ params, searchParams }: Props) {
  const { id } = await params;
  const { embed } = await searchParams;
  const form = await loadPublicForm(id);
  if (!form) notFound();
  const embedded = embed === "1";

  return (
    <main className={cn("flex justify-center px-4", embedded ? "py-4" : "min-h-svh items-center py-10")}>
      <div className={cn("w-full max-w-md", !embedded && "rounded-lg border bg-card p-8 shadow-xl shadow-black/10")}>
        <div className="mb-6 flex items-center gap-3">
          <ProjectLogo project={form.project} />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold">{form.project.name}</h1>
            <p className="text-sm text-muted-foreground">Leave your details and we&apos;ll get back to you.</p>
          </div>
        </div>
        {form.isActive ? (
          <LeadForm publicId={form.publicId} />
        ) : (
          <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
            This form isn&apos;t accepting submissions right now.
          </p>
        )}
      </div>
    </main>
  );
}

function FormSkeleton() {
  return (
    <main className="flex min-h-svh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md space-y-4">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-9" />
        <Skeleton className="h-9" />
        <Skeleton className="h-9" />
        <Skeleton className="h-24" />
        <Skeleton className="h-9" />
      </div>
    </main>
  );
}
