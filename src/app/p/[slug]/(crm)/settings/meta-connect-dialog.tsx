"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BranchField, SelectField, TextField, toOptions } from "@/components/crm/fields";
import { onSubmitForm, useAction } from "@/components/crm/use-action";
import { SubmitButton } from "@/components/submit-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { MetaFlow, MetaPageOption } from "@/lib/types";
import { cn } from "@/lib/utils";
import { connectMetaPage } from "./actions";

type Lookups = {
  services: { id: string; name: string; is_active?: boolean }[];
  branches: { id: string; name: string; is_active?: boolean }[];
  multiBranch: boolean;
};

export function connectMeta(slug: string) {
  window.location.assign(`/api/meta/connect?slug=${encodeURIComponent(slug)}`);
}

const PROBLEMS: Record<string, string> = {
  not_configured: "Meta isn't set up on this server yet. Ask your CRM provider to add the Meta app settings.",
  cancelled: "Facebook login was cancelled, so nothing was connected.",
  permissions: "Some permissions were turned off. Connect again and allow all of them so leads can be received.",
  no_pages: "No Facebook Pages were shared. Connect again and select the Page that runs your lead ads.",
  expired: "Your Facebook login has expired. Connect again to choose a Page.",
  failed: "Couldn't connect to Facebook. Please try again.",
};

const STATUS_LABEL: Record<MetaPageOption["status"], string | null> = {
  available: null,
  connected: "Connected · refresh access",
  taken: "Used by another CRM project",
  no_access: "Needs advertising access",
};

const selectable = (page: MetaPageOption) => page.status === "available" || page.status === "connected";

export function MetaConnectDialog({ slug, flow, lookups }: { slug: string; flow: MetaFlow; lookups: Lookups }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [open, setOpen] = useState(true);
  const [pageId, setPageId] = useState(() => flow.pages.find(selectable)?.id ?? null);
  const page = flow.pages.find((p) => p.id === pageId) ?? null;

  const close = () => {
    setOpen(false);
    router.replace(`/p/${slug}/settings?tab=api`, { scroll: false });
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-h-[95svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{flow.status === "select" ? "Choose a Facebook Page" : "Connect Meta Lead Ads"}</DialogTitle>
          <DialogDescription>
            {flow.status === "select"
              ? "Leads from this Page's Facebook and Instagram instant forms will arrive in this project."
              : (PROBLEMS[flow.status] ?? PROBLEMS.failed)}
          </DialogDescription>
        </DialogHeader>

        {flow.status !== "select" ? (
          flow.status !== "not_configured" && <Button onClick={() => connectMeta(slug)}>Connect again</Button>
        ) : (
          <form
            onSubmit={onSubmitForm((fd) => page && run(() => connectMetaPage(slug, page.id, fd), close))}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div role="radiogroup" aria-label="Facebook Page" className="max-h-60 space-y-2 overflow-y-auto sm:col-span-2">
              {flow.pages.map((p) => (
                <label
                  key={p.id}
                  className={cn(
                    "flex items-center gap-3 rounded-lg border p-3 text-sm",
                    selectable(p) ? "cursor-pointer hover:bg-muted/40" : "opacity-60",
                    p.id === pageId && "border-primary bg-primary/10",
                  )}
                >
                  <input
                    type="radio"
                    name="page"
                    value={p.id}
                    checked={p.id === pageId}
                    disabled={!selectable(p)}
                    onChange={() => setPageId(p.id)}
                    className="accent-primary"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                  {STATUS_LABEL[p.status] && <span className="shrink-0 text-xs text-muted-foreground">{STATUS_LABEL[p.status]}</span>}
                </label>
              ))}
            </div>

            {page?.status === "available" && (
              <>
                <TextField key={page.id} label="Name" name="name" required maxLength={80} defaultValue={page.name.slice(0, 80)} />
                <TextField label="Lead source" name="source" required maxLength={80} defaultValue="Meta Ads" />
                <SelectField
                  label="Service"
                  name="service_id"
                  noneLabel="No service"
                  options={toOptions(lookups.services, null)}
                  className={cn(!lookups.multiBranch && "sm:col-span-2")}
                />
                <BranchField lookups={lookups} />
              </>
            )}

            <SubmitButton pending={pending} pendingText="Connecting…" disabled={!page} className="sm:col-span-2">
              {page?.status === "connected" ? "Reconnect Page" : "Connect Page"}
            </SubmitButton>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
