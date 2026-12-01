"use client";

import { RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function ErrorView({ error, retry, homeHref, homeLabel }: { error: unknown; retry: () => void; homeHref: string; homeLabel: string }) {
  const offline = useSyncExternalStore(subscribeOnline, () => !navigator.onLine, () => false);
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null;

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center px-4 py-24 text-center">
      <span className="mb-4 grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">
        <TriangleAlertIcon className="size-6" />
      </span>
      <h1 className="text-xl font-semibold">{offline ? "You're offline" : "Something went wrong"}</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        {offline
          ? "Check your internet connection, then try again."
          : "This page couldn't load. Try again, and if it keeps happening, let your admin know."}
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={retry}>
          <RotateCwIcon /> Try again
        </Button>
        <Button variant="outline" asChild>
          <Link href={homeHref}>{homeLabel}</Link>
        </Button>
      </div>
      {digest && <p className="mt-6 font-mono text-xs text-muted-foreground">Error reference: {digest}</p>}
    </div>
  );
}
