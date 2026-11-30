"use client";

import { useParams } from "next/navigation";
import { ErrorView } from "@/components/error-view";

export default function CrmError({ error, retry }: { error: unknown; retry: () => void }) {
  const { slug } = useParams<{ slug: string }>();
  return <ErrorView error={error} retry={retry} homeHref={`/p/${slug}/dashboard`} homeLabel="Back to dashboard" />;
}
