"use client";

import { ErrorView } from "@/components/error-view";
import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-svh bg-background font-sans text-foreground antialiased">
        <title>Something went wrong · CRM</title>
        <main className="grid min-h-svh place-items-center">
          <ErrorView error={error} retry={retry} homeHref="/" homeLabel="Go to home page" />
        </main>
      </body>
    </html>
  );
}
