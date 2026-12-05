"use client";

import { formatDistanceToNow } from "date-fns";
import {
  CircleCheckIcon,
  CodeXmlIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  GlobeIcon,
  MoreHorizontalIcon,
  MousePointerClickIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  Settings2Icon,
  Trash2Icon,
  TriangleAlertIcon,
  UsersRoundIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { BranchField, Field, SelectField, TextField, toOptions } from "@/components/crm/fields";
import { onSubmitForm, useAction } from "@/components/crm/use-action";
import { SubmitButton } from "@/components/submit-button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { IntegrationKind, IntegrationRow } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  createIntegration,
  deleteIntegration,
  rotateIntegrationSecret,
  setIntegrationActive,
  updateIntegration,
} from "./actions";
import { ApiSection } from "./api-section";
import { CopyButton } from "./copy-button";

type Lookups = {
  services: { id: string; name: string; is_active?: boolean }[];
  branches: { id: string; name: string; is_active?: boolean }[];
  multiBranch: boolean;
  sources: string[];
};

const KINDS: Record<IntegrationKind, { label: string; icon: React.ComponentType<{ className?: string }>; tone: string; defaultSource: string }> = {
  website_form: { label: "Website form", icon: GlobeIcon, tone: "bg-sky-500/15 text-sky-600 dark:text-sky-400", defaultSource: "Website" },
  google_ads: { label: "Google Ads lead form", icon: MousePointerClickIcon, tone: "bg-amber-500/15 text-amber-600 dark:text-amber-400", defaultSource: "Google Ads" },
};

function useOrigin() {
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
  }, []);
  return origin;
}

const isPrivateOrigin = (origin: string) => /^https?:\/\/(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.)/.test(origin);

export function IntegrationsSection({
  slug,
  isAdmin,
  apiKey,
  integrations,
  lookups,
}: {
  slug: string;
  isAdmin: boolean;
  apiKey: string | null;
  integrations: IntegrationRow[];
  lookups: Lookups;
}) {
  const origin = useOrigin();
  const [creating, setCreating] = useState<IntegrationKind | null>(null);
  const [editing, setEditing] = useState<IntegrationRow | null>(null);
  const [setupId, setSetupId] = useState<string | null>(null);
  const [apiOpen, setApiOpen] = useState(false);
  const setupRow = integrations.find((i) => i.id === setupId) ?? null;

  if (!isAdmin) {
    return <p className="text-sm text-muted-foreground">Only project admins can view and manage integrations.</p>;
  }

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Connect where your enquiries come from. New leads land in your pipeline automatically, tagged with their source. If the same phone
        number enquires again, it&apos;s logged as a repeat enquiry on the existing lead.
      </p>

      {origin && isPrivateOrigin(origin) && (
        <div className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <p>
            You&apos;re on <code className="font-mono">{new URL(origin).host}</code>. Google Ads and websites on the internet can&apos;t reach
            this address. Deploy the CRM to a public HTTPS domain (or use a tunnel like ngrok while testing) before connecting live sources.
          </p>
        </div>
      )}

      <section className="space-y-3">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Add a connection</h3>
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          <ConnectorCard
            kind="website_form"
            title="Website form"
            description="Embed a ready-made form, share a link, or connect the form you already have."
            action={
              <Button size="sm" onClick={() => setCreating("website_form")}>
                <PlusIcon /> Add form
              </Button>
            }
          />
          <ConnectorCard
            kind="google_ads"
            title="Google Ads lead forms"
            description="Leads from Google Ads lead form assets arrive instantly through Google's webhook."
            action={
              <Button size="sm" onClick={() => setCreating("google_ads")}>
                <PlusIcon /> Connect
              </Button>
            }
          />
          <ConnectorCard
            icon={UsersRoundIcon}
            tone="bg-blue-500/15 text-blue-600 dark:text-blue-400"
            title="Meta Lead Ads"
            description="Facebook and Instagram instant forms. Needs a Meta app approval."
            action={
              <Button size="sm" variant="outline" disabled>
                Coming soon
              </Button>
            }
          />
          <ConnectorCard
            icon={CodeXmlIcon}
            tone="bg-violet-500/15 text-violet-600 dark:text-violet-400"
            title="Developer API"
            description="Project API key for Zapier, Make, Pabbly, chatbots or your own code."
            action={
              <Button size="sm" variant="outline" onClick={() => setApiOpen(true)}>
                View API key
              </Button>
            }
          />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Your connections</h3>
        {integrations.length === 0 ? (
          <div className="rounded-md border border-dashed bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
            Nothing connected yet. Add a website form or connect Google Ads to start receiving leads.
          </div>
        ) : (
          <ul className="divide-y overflow-hidden rounded-lg border">
            {integrations.map((row) => (
              <IntegrationItem key={row.id} slug={slug} row={row} onSetup={() => setSetupId(row.id)} onEdit={() => setEditing(row)} />
            ))}
          </ul>
        )}
      </section>

      <IntegrationDialog
        slug={slug}
        kind={creating ?? editing?.kind ?? "website_form"}
        row={editing}
        open={Boolean(creating || editing)}
        lookups={lookups}
        onOpenChange={(open) => {
          if (!open) {
            setCreating(null);
            setEditing(null);
          }
        }}
        onCreated={(id) => setSetupId(id)}
      />

      <Dialog open={Boolean(setupRow)} onOpenChange={(open) => !open && setSetupId(null)}>
        <DialogContent className="sm:max-w-2xl">
          {setupRow && <SetupContent row={setupRow} origin={origin} />}
        </DialogContent>
      </Dialog>

      <Dialog open={apiOpen} onOpenChange={setApiOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Developer API</DialogTitle>
            <DialogDescription>For developers and automation tools. Websites and Google Ads are easier to set up with the connections above.</DialogDescription>
          </DialogHeader>
          <ApiSection slug={slug} apiKey={apiKey} isAdmin={isAdmin} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KindIcon({ icon: Icon, tone, className }: { icon: React.ComponentType<{ className?: string }>; tone: string; className?: string }) {
  return (
    <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", tone, className)}>
      <Icon className="size-4.5" />
    </span>
  );
}

function ConnectorCard({
  kind,
  icon,
  tone,
  title,
  description,
  action,
}: {
  kind?: IntegrationKind;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: string;
  title: string;
  description: string;
  action: React.ReactNode;
}) {
  const meta = kind ? KINDS[kind] : null;
  return (
    <div className="flex flex-col rounded-lg border bg-card p-4">
      <KindIcon icon={meta?.icon ?? icon!} tone={meta?.tone ?? tone!} />
      <div className="mt-3 font-semibold">{title}</div>
      <p className="mt-1 mb-4 flex-1 text-sm text-muted-foreground">{description}</p>
      <div>{action}</div>
    </div>
  );
}

const ago = (iso: string) => formatDistanceToNow(new Date(iso), { addSuffix: true });

function IntegrationItem({ slug, row, onSetup, onEdit }: { slug: string; row: IntegrationRow; onSetup: () => void; onEdit: () => void }) {
  const { pending, run } = useAction();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const meta = KINDS[row.kind];

  const status = row.last_lead_at
    ? `${row.lead_count} ${row.lead_count === 1 ? "lead" : "leads"} · last ${ago(row.last_lead_at)}`
    : row.kind === "google_ads" && row.last_test_at
      ? `Test data received ${ago(row.last_test_at)} · waiting for the first real lead`
      : "No leads yet";

  return (
    <li className="flex flex-wrap items-center gap-3 bg-card px-4 py-3">
      <KindIcon icon={meta.icon} tone={meta.tone} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="truncate font-medium">{row.name}</span>
          <span className="text-xs text-muted-foreground">
            {meta.label} · source “{row.source}”
          </span>
        </div>
        <div className={cn("mt-0.5 flex items-center gap-1.5 text-xs", row.last_lead_at || row.last_test_at ? "text-foreground/80" : "text-muted-foreground")}>
          {(row.last_lead_at || row.last_test_at) && <CircleCheckIcon className="size-3.5 text-emerald-500" />}
          {status}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          {row.is_active ? "Active" : "Paused"}
          <Switch checked={row.is_active} disabled={pending} onCheckedChange={(v) => run(() => setIntegrationActive(slug, row.id, v))} />
        </label>
        <Button variant="outline" size="sm" onClick={onSetup}>
          <Settings2Icon /> Setup
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label="More actions">
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onEdit}>
              <PencilIcon /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setConfirmRotate(true)}>
              <RefreshCwIcon /> Regenerate key
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
              <Trash2Icon /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{row.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {row.kind === "website_form"
                ? "The form and its link stop working immediately. Leads already received stay in your CRM."
                : "Google Ads can no longer send leads to this webhook. Leads already received stay in your CRM."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => run(() => deleteIntegration(slug, row.id))}>
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmRotate} onOpenChange={setConfirmRotate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regenerate the {row.kind === "google_ads" ? "webhook" : "server"} key?</AlertDialogTitle>
            <AlertDialogDescription>
              {row.kind === "google_ads"
                ? "The current key stops working immediately. Paste the new key into your Google Ads lead form."
                : "The current key stops working immediately. Update CRM_FORM_KEY on your website. Embeds and the hosted link keep working."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => run(() => rotateIntegrationSecret(slug, row.id), onSetup)}>Regenerate</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function IntegrationDialog({
  slug,
  kind,
  row,
  open,
  lookups,
  onOpenChange,
  onCreated,
}: {
  slug: string;
  kind: IntegrationKind;
  row: IntegrationRow | null;
  open: boolean;
  lookups: Lookups;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: string) => void;
}) {
  const { pending, run } = useAction();
  const meta = KINDS[kind];

  const submit = (fd: FormData) =>
    row
      ? run(() => updateIntegration(slug, row.id, fd), () => onOpenChange(false))
      : run(
          () => createIntegration(slug, kind, fd),
          (r) => {
            onOpenChange(false);
            if (r.data?.id) onCreated(r.data.id);
          },
        );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[95svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {row ? `Edit ${meta.label.toLowerCase()}` : kind === "website_form" ? "Add a website form" : "Connect Google Ads lead forms"}
          </DialogTitle>
          <DialogDescription>
            {kind === "website_form"
              ? "Every submission becomes a lead with the source, service and branch you pick here."
              : "Leads get the source, service and branch you pick here. Use one connection per campaign to tell them apart."}
          </DialogDescription>
        </DialogHeader>
        <form key={row?.id ?? kind} onSubmit={onSubmitForm(submit)} className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Name"
            name="name"
            required
            maxLength={80}
            defaultValue={row?.name ?? ""}
            placeholder={kind === "website_form" ? "Homepage contact form" : "Google Ads – Search campaign"}
          />
          <Field label="Lead source" htmlFor="integration-source">
            <Input
              id="integration-source"
              name="source"
              list="integration-sources"
              maxLength={80}
              defaultValue={row?.source ?? meta.defaultSource}
              required
            />
            <datalist id="integration-sources">
              {lookups.sources.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <SelectField
            label="Service"
            name="service_id"
            noneLabel="No service"
            options={toOptions(lookups.services, row?.service_id)}
            defaultValue={row?.service_id}
            className={cn(!lookups.multiBranch && "sm:col-span-2")}
          />
          <BranchField lookups={lookups} value={row?.branch_id} />

          {kind === "website_form" && (
            <>
              <Field label="Allowed websites (optional)" htmlFor="integration-domains">
                <Input
                  id="integration-domains"
                  name="allowed_domains"
                  placeholder="example.com, shop.example.com"
                  defaultValue={row?.allowed_domains.join(", ") ?? ""}
                />
                <p className="text-xs text-muted-foreground">Empty = accept from any site. Hosted link always works.</p>
              </Field>
              <Field label="Thank-you page URL (optional)" htmlFor="integration-redirect">
                <Input
                  id="integration-redirect"
                  name="redirect_url"
                  type="url"
                  placeholder="https://example.com/thank-you"
                  defaultValue={row?.redirect_url ?? ""}
                />
                <p className="text-xs text-muted-foreground">Used after submitting your own HTML form.</p>
              </Field>
              <Field label="Thank-you message (optional)" htmlFor="integration-success" className="sm:col-span-2">
                <Textarea
                  id="integration-success"
                  name="success_message"
                  rows={2}
                  maxLength={500}
                  className="min-h-0"
                  placeholder="Thanks! We've received your details and will get in touch soon."
                  defaultValue={row?.success_message ?? ""}
                />
              </Field>
            </>
          )}

          <SubmitButton pending={pending} className="sm:col-span-2">{row ? "Save" : kind === "website_form" ? "Create form" : "Create webhook"}</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Snippet({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{label}</div>
        <CopyButton value={value} />
      </div>
      {multiline ? (
        <pre className="overflow-x-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-relaxed">{value}</pre>
      ) : (
        <code className="block truncate rounded-lg border bg-muted/40 px-3 py-2 font-mono text-sm">{value}</code>
      )}
    </div>
  );
}

function SetupContent({ row, origin }: { row: IntegrationRow; origin: string }) {
  return row.kind === "website_form" ? <WebsiteFormSetup row={row} origin={origin} /> : <GoogleAdsSetup row={row} origin={origin} />;
}

function WebsiteFormSetup({ row, origin }: { row: IntegrationRow; origin: string }) {
  const link = `${origin}/f/${row.public_id}`;
  const endpoint = `${origin}/api/v1/forms/${row.public_id}`;
  const iframe = `<iframe src="${link}?embed=1" title="${row.name.replace(/"/g, "&quot;")}" style="width:100%;max-width:480px;min-height:560px;border:0" loading="lazy"></iframe>`;
  const html = `<form action="${endpoint}" method="POST">
  <input name="name" placeholder="Your name" required>
  <input name="phone" type="tel" placeholder="Phone number" required>
  <input name="email" type="email" placeholder="Email">
  <textarea name="message" placeholder="How can we help?"></textarea>
  <!-- spam trap: keep hidden and empty -->
  <input name="_gotcha" style="display:none" tabindex="-1" autocomplete="off">
  <button type="submit">Send</button>
</form>`;
  const js = `await fetch("${endpoint}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ name, phone, email, message }),
}); // → { ok: true, message }`;
  const server = `await fetch(process.env.CRM_FORM_URL, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-form-key": process.env.CRM_FORM_KEY,
  },
  body: JSON.stringify({ name, phone, email, message, subject }),
});`;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Set up “{row.name}”</DialogTitle>
        <DialogDescription>Pick whichever fits your website. All three send leads to this project with source “{row.source}”.</DialogDescription>
      </DialogHeader>
      <Tabs defaultValue="embed" className="min-w-0">
        <TabsList>
          <TabsTrigger value="embed">Embed</TabsTrigger>
          <TabsTrigger value="link">Share a link</TabsTrigger>
          <TabsTrigger value="own">Your own form</TabsTrigger>
          <TabsTrigger value="server">From your server</TabsTrigger>
        </TabsList>

        <TabsContent value="embed" className="space-y-3 pt-2">
          <p className="text-sm text-muted-foreground">
            Paste this into an HTML block on your site: WordPress “Custom HTML” block, Elementor “HTML” widget, Wix “Embed code”, Webflow
            “Embed” or Shopify “Custom liquid”.
          </p>
          <Snippet label="Embed code" value={iframe} multiline />
        </TabsContent>

        <TabsContent value="link" className="space-y-3 pt-2">
          <p className="text-sm text-muted-foreground">
            A hosted form page for your Instagram bio, WhatsApp, Google Business Profile or a QR code. Add{" "}
            <code className="font-mono">?utm_source=instagram</code> to the link to record where people came from. It&apos;s saved in the
            lead&apos;s notes.
          </p>
          <Snippet label="Form link" value={link} />
          <Button variant="outline" size="sm" asChild>
            <a href={link} target="_blank" rel="noreferrer">
              <ExternalLinkIcon /> Open form
            </a>
          </Button>
        </TabsContent>

        <TabsContent value="own" className="space-y-4 pt-2">
          <p className="text-sm text-muted-foreground">
            Keep your existing design. Point your form&apos;s <code className="font-mono">action</code> at this URL, or use it as the
            webhook URL in a form plugin (Elementor Forms, WPForms, Contact Form 7 webhook add-ons, Webflow, Framer…).
          </p>
          <Snippet label="Form action / webhook URL" value={endpoint} />
          <Snippet label="HTML example" value={html} multiline />
          <Snippet label="Or with JavaScript" value={js} multiline />
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              Recognised fields: <code>name</code> (or <code>first_name</code> + <code>last_name</code>), <code>phone</code>/
              <code>mobile</code>/<code>whatsapp</code>, <code>email</code>, <code>message</code>. A name or phone is required.
            </li>
            <li>Any other fields (city, budget, UTM tags…) are saved in the lead&apos;s notes.</li>
            <li>Max 5 submissions per visitor every 10 minutes. Filled-in <code>_gotcha</code> fields are treated as spam and dropped.</li>
          </ul>
        </TabsContent>

        <TabsContent value="server" className="space-y-4 pt-2">
          <p className="text-sm text-muted-foreground">
            For sites built with code (Next.js, PHP, Node…) whose server already handles the form. Send each submission from your server with
            this key. Keyed requests skip the spam limits and allowed-websites check, so keep the key on the server, never in browser code.
          </p>
          <Snippet label="CRM_FORM_URL" value={endpoint} />
          <div className="space-y-1.5">
            <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">CRM_FORM_KEY</div>
            <SecretField secret={row.secret} />
          </div>
          <Snippet label="Server code" value={server} multiline />
        </TabsContent>
      </Tabs>
    </>
  );
}

function GoogleAdsSetup({ row, origin }: { row: IntegrationRow; origin: string }) {
  const router = useRouter();
  const [pending, startRefresh] = useTransition();
  const url = `${origin}/api/v1/integrations/google-ads/${row.public_id}`;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Connect “{row.name}” to Google Ads</DialogTitle>
        <DialogDescription>Takes about two minutes. You&apos;ll need edit access to the Google Ads account.</DialogDescription>
      </DialogHeader>
      <ol className="space-y-5 text-sm">
        <Step n={1}>
          In Google Ads, open the campaign&apos;s <b>lead form asset</b> (Assets → Lead forms → edit). Scroll to <b>Lead delivery options</b>{" "}
          and choose <b>Webhook integration</b>.
        </Step>
        <Step n={2}>
          <p className="mb-2">Paste this into <b>Webhook URL</b>:</p>
          <Snippet label="Webhook URL" value={url} />
        </Step>
        <Step n={3}>
          <p className="mb-2">Paste this into <b>Key</b>:</p>
          <SecretField secret={row.secret} />
        </Step>
        <Step n={4}>
          <p>
            Click <b>Send test data</b> in Google Ads, then check here. Test data only confirms the connection. It doesn&apos;t create a
            lead.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {row.last_test_at ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CircleCheckIcon className="size-3.5" /> Test received {ago(row.last_test_at)}
              </span>
            ) : (
              <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">No test received yet</span>
            )}
            <Button variant="ghost" size="sm" disabled={pending} onClick={() => startRefresh(() => router.refresh())}>
              <RefreshCwIcon className={cn(pending && "animate-spin")} /> Check again
            </Button>
          </div>
        </Step>
        <Step n={5}>
          Save the lead form. New leads arrive within seconds with their name, phone and email. Answers to extra questions go into the
          lead&apos;s notes.
        </Step>
      </ol>
      <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
        Google doesn&apos;t send the campaign name, only its ID (saved in notes). To tell campaigns apart, create one connection per campaign
        with its own service or source.
      </p>
    </>
  );
}

function SecretField({ secret }: { secret: string }) {
  const [reveal, setReveal] = useState(false);
  const masked = `${secret.slice(0, 4)}${"•".repeat(20)}${secret.slice(-4)}`;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="min-w-0 flex-1 truncate rounded-lg border bg-muted/40 px-3 py-2 font-mono text-sm">{reveal ? secret : masked}</code>
      <Button variant="outline" size="sm" onClick={() => setReveal((r) => !r)}>
        {reveal ? <EyeOffIcon /> : <EyeIcon />}
        {reveal ? "Hide" : "Reveal"}
      </Button>
      <CopyButton value={secret} />
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{n}</span>
      <div className="min-w-0 flex-1 pt-0.5">{children}</div>
    </li>
  );
}
