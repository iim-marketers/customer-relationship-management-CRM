"use client";

import { ErrorView } from "@/components/error-view";

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="grid min-h-svh place-items-center">
      <ErrorView error={error} retry={retry} homeHref="/" homeLabel="Go to home page" />
    </main>
  );
}
