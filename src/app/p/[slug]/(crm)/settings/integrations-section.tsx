"use client";

import { formatDistanceToNow } from "date-fns";
import {
  ArrowRightIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FormInputIcon,
  InfoIcon,
  LayoutTemplateIcon,
  Link2Icon,
  MoreHorizontalIcon,
  PencilIcon,
  PlugZapIcon,
  PlusIcon,
  RefreshCwIcon,
  ServerIcon,
  Settings2Icon,
  ShieldAlertIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, useTransition } from "react";
import {
  BranchField,
  Field,
  SelectField,
  TextField,
  toOptions,
} from "@/components/crm/fields";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { IntegrationKind, IntegrationRow, MetaFlow } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  createIntegration,
  deleteIntegration,
  retryMetaLeads,
  rotateIntegrationSecret,
  setIntegrationActive,
  updateIntegration,
} from "./actions";
import { ApiSection } from "./api-section";
import { CopyButton } from "./copy-button";
import { connectMeta, MetaConnectDialog } from "./meta-connect-dialog";

type Lookups = {
  services: { id: string; name: string; is_active?: boolean }[];
  branches: { id: string; name: string; is_active?: boolean }[];
  multiBranch: boolean;
  sources: string[];
};

const BRAND_TONE = "bg-white ring-1 ring-black/5 dark:ring-white/10";

function imageIcon(src: string) {
  return function ImageIcon({ className }: { className?: string }) {
    return (
      <Image
        src={src}
        alt=""
        width={28}
        height={28}
        unoptimized
        className={cn("object-contain", className)}
      />
    );
  };
}

const GoogleAdsLogo = imageIcon("/brands/google-ads.svg");
const MetaLogo = imageIcon("/brands/meta.svg");
const WebsiteFormIcon = imageIcon("/icons/website-form.svg");
const DeveloperApiIcon = imageIcon("/icons/developer-api.svg");

const KINDS: Record<
  IntegrationKind,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: string;
    defaultSource: string;
  }
> = {
  website_form: {
    label: "Website form",
    icon: WebsiteFormIcon,
    tone: BRAND_TONE,
    defaultSource: "Website",
  },
  google_ads: {
    label: "Google Ads lead form",
    icon: GoogleAdsLogo,
    tone: BRAND_TONE,
    defaultSource: "Google Ads",
  },
  meta_ads: {
    label: "Meta Lead Ads",
    icon: MetaLogo,
    tone: BRAND_TONE,
    defaultSource: "Meta Ads",
  },
};

function useOrigin() {
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
  }, []);
  return origin;
}

const isPrivateOrigin = (origin: string) =>
  /^https?:\/\/(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.)/.test(origin);

export function IntegrationsSection({
  slug,
  isAdmin,
  apiKey,
  integrations,
  metaFlow,
  lookups,
}: {
  slug: string;
  isAdmin: boolean;
  apiKey: string | null;
  integrations: IntegrationRow[];
  metaFlow: MetaFlow | null;
  lookups: Lookups;
}) {
  const origin = useOrigin();
  const [creating, setCreating] = useState<IntegrationKind | null>(null);
  const [editing, setEditing] = useState<IntegrationRow | null>(null);
  const [setupId, setSetupId] = useState<string | null>(null);
  const [apiOpen, setApiOpen] = useState(false);
  const setupRow = integrations.find((i) => i.id === setupId) ?? null;
  const addConnection = (kind: IntegrationKind) =>
    kind === "meta_ads" ? connectMeta(slug) : setCreating(kind);

  if (!isAdmin) {
    return (
      <p className="text-sm text-muted-foreground">
        Only project admins can view and manage integrations.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Connect where your enquiries come from. New leads land in your pipeline
        automatically, tagged with their source. If the same phone number
        enquires again, it&apos;s logged as a repeat enquiry on the existing
        lead.
      </p>

      {/* {origin && isPrivateOrigin(origin) && (
        <div className="flex gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <p>
            You&apos;re on{" "}
            <code className="font-mono">{new URL(origin).host}</code>. Google
            Ads and websites on the internet can&apos;t reach this address.
            Deploy the CRM to a public HTTPS domain (or use a tunnel like ngrok
            while testing) before connecting live sources.
          </p>
        </div>
      )} */}

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Your connections
          </h3>
          {integrations.length > 0 && (
            <AddConnectionMenu
              onAdd={addConnection}
              onApi={() => setApiOpen(true)}
            />
          )}
        </div>
        {integrations.length === 0 ? (
          <div className="rounded-xl border bg-muted/30 p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <PlugZapIcon className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold">No connections yet</p>
                <p className="text-sm text-muted-foreground">
                  Choose a source below to start capturing leads automatically.
                </p>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {SOURCES.map((source) => (
                <ConnectorCard
                  key={source.key}
                  source={source}
                  onClick={sourceAction(source.key, addConnection, () =>
                    setApiOpen(true),
                  )}
                />
              ))}
            </div>
          </div>
        ) : (
          <ul className="divide-y overflow-hidden rounded-lg border">
            {integrations.map((row) => (
              <IntegrationItem
                key={row.id}
                slug={slug}
                row={row}
                onSetup={() => setSetupId(row.id)}
                onEdit={() => setEditing(row)}
              />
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

      {metaFlow && (
        <MetaConnectDialog slug={slug} flow={metaFlow} lookups={lookups} />
      )}

      <Dialog
        open={Boolean(setupRow)}
        onOpenChange={(open) => !open && setSetupId(null)}
      >
        <DialogContent
          className={cn(
            "flex flex-col gap-0 p-5 sm:max-w-2xl",
            setupRow?.kind === "google_ads"
              ? "max-h-[90svh]"
              : "h-[min(660px,90svh)]",
          )}
        >
          {setupRow && (
            <SetupContent key={setupRow.id} row={setupRow} origin={origin} />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={apiOpen} onOpenChange={setApiOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Developer API</DialogTitle>
            <DialogDescription>
              For developers and automation tools. Websites and Google Ads are
              easier to set up with the connections above.
            </DialogDescription>
          </DialogHeader>
          <ApiSection slug={slug} apiKey={apiKey} isAdmin={isAdmin} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function KindIcon({
  icon: Icon,
  tone,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-xl",
        tone,
        className,
      )}
    >
      <Icon className="size-7" />
    </span>
  );
}

type SourceKey = IntegrationKind | "api";

type Source = {
  key: SourceKey;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  actionLabel: string;
};

const SOURCES: Source[] = [
  {
    key: "website_form",
    title: "Website form",
    description: "Embed, share a link, or connect your own form.",
    icon: WebsiteFormIcon,
    actionLabel: "Add form",
  },
  {
    key: "google_ads",
    title: "Google Ads",
    description: "Instant leads from your lead form assets.",
    icon: GoogleAdsLogo,
    actionLabel: "Connect",
  },
  {
    key: "meta_ads",
    title: "Meta Lead Ads",
    description: "Facebook and Instagram instant forms.",
    icon: MetaLogo,
    actionLabel: "Connect",
  },
  {
    key: "api",
    title: "Developer API",
    description: "For Zapier, Make, Pabbly or your own code.",
    icon: DeveloperApiIcon,
    actionLabel: "View API key",
  },
];

function sourceAction(
  key: SourceKey,
  onAdd: (kind: IntegrationKind) => void,
  onApi: () => void,
) {
  return key === "api" ? onApi : () => onAdd(key);
}

function AddConnectionMenu({
  onAdd,
  onApi,
}: {
  onAdd: (kind: IntegrationKind) => void;
  onApi: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm">
          <PlusIcon /> Add connection <ChevronDownIcon className="opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-[min(20rem,calc(100vw-2rem))] p-1.5"
      >
        {SOURCES.map((source) => {
          const action = sourceAction(source.key, onAdd, onApi);
          return (
            <Fragment key={source.key}>
              {source.key === "api" && <DropdownMenuSeparator />}
              <DropdownMenuItem
                onSelect={action}
                className="items-center gap-3 rounded-md p-2"
              >
                <span
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-lg",
                    BRAND_TONE,
                  )}
                >
                  <source.icon className="size-5.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{source.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {source.description}
                  </span>
                </span>
              </DropdownMenuItem>
            </Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ConnectorCard({
  source,
  onClick,
}: {
  source: Source;
  onClick: () => void;
}) {
  return (
    <div className="flex h-full flex-col rounded-xl border bg-card p-4">
      <KindIcon icon={source.icon} tone={BRAND_TONE} />
      <h4 className="mt-3 font-semibold">{source.title}</h4>
      <p className="mt-1 text-sm text-muted-foreground">{source.description}</p>
      <div className="mt-auto pt-4">
        <Button
          size="sm"
          variant={source.key === "api" ? "outline" : "default"}
          onClick={onClick}
        >
          {source.key !== "api" && <PlusIcon />}
          {source.actionLabel}
          {source.key === "api" && <ArrowRightIcon />}
        </Button>
      </div>
    </div>
  );
}

const ago = (iso: string) =>
  formatDistanceToNow(new Date(iso), { addSuffix: true });

function IntegrationItem({
  slug,
  row,
  onSetup,
  onEdit,
}: {
  slug: string;
  row: IntegrationRow;
  onSetup: () => void;
  onEdit: () => void;
}) {
  const { pending, run } = useAction();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmRotate, setConfirmRotate] = useState(false);
  const meta = KINDS[row.kind];
  const isMeta = row.kind === "meta_ads";
  const needsReconnect =
    isMeta && (!row.meta_page || row.meta_page.needs_reconnect);
  const waiting = row.meta_pending.length;

  const status = row.last_lead_at
    ? `${row.lead_count} ${row.lead_count === 1 ? "lead" : "leads"} · last ${ago(row.last_lead_at)}`
    : row.kind !== "website_form" && row.last_test_at
      ? `Test data received ${ago(row.last_test_at)} · waiting for the first real lead`
      : "No leads yet";

  return (
    <li className="flex flex-col gap-3 bg-card px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <KindIcon icon={meta.icon} tone={meta.tone} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-col gap-x-2 lg:flex-row lg:items-baseline">
            <span className="truncate font-medium" title={row.name}>
              {row.name}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {meta.label}
              {row.meta_page && ` · ${row.meta_page.page_name}`} · source “
              {row.source}”
            </span>
          </div>
          <div
            className={cn(
              "mt-0.5 flex items-start gap-1.5 text-xs",
              row.last_lead_at || row.last_test_at
                ? "text-foreground/80"
                : "text-muted-foreground",
            )}
          >
            {(row.last_lead_at || row.last_test_at) && (
              <CircleCheckIcon className="mt-px size-3.5 shrink-0 text-emerald-500" />
            )}
            <span className="min-w-0">{status}</span>
          </div>
          {(needsReconnect || waiting > 0) && (
            <div className="mt-1 flex items-start gap-1.5 text-xs text-amber-600 dark:text-amber-400">
              <TriangleAlertIcon className="mt-px size-3.5 shrink-0" />
              <span className="min-w-0">
                {needsReconnect && "Facebook access has stopped working. "}
                {waiting > 0 &&
                  `${waiting} ${waiting === 1 ? "lead" : "leads"} waiting to be imported.`}
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-between gap-2 border-t pt-3 sm:justify-end sm:border-t-0 sm:pt-0">
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch
            checked={row.is_active}
            disabled={pending}
            onCheckedChange={(v) =>
              run(() => setIntegrationActive(slug, row.id, v))
            }
          />
          {row.is_active ? "Active" : "Paused"}
        </label>
        <div className="flex items-center gap-1">
          {isMeta ? (
            <Button
              variant={needsReconnect ? "default" : "outline"}
              size="sm"
              onClick={() => connectMeta(slug)}
            >
              <RefreshCwIcon /> Reconnect
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={onSetup}>
              <Settings2Icon /> Setup
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="More actions">
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto min-w-44">
              <DropdownMenuItem
                className="gap-2 px-2 py-1.5 whitespace-nowrap"
                onSelect={onEdit}
              >
                <PencilIcon className="text-muted-foreground" /> Edit
              </DropdownMenuItem>
              {!isMeta && (
                <DropdownMenuItem
                  className="gap-2 px-2 py-1.5 whitespace-nowrap"
                  onSelect={() => setConfirmRotate(true)}
                >
                  <RefreshCwIcon className="text-muted-foreground" /> Regenerate
                  key
                </DropdownMenuItem>
              )}
              {waiting > 0 && (
                <DropdownMenuItem
                  className="gap-2 px-2 py-1.5 whitespace-nowrap"
                  disabled={pending}
                  onSelect={() => run(() => retryMetaLeads(slug, row.id))}
                >
                  <RefreshCwIcon className="text-muted-foreground" /> Retry
                  waiting leads
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                className="gap-2 px-2 py-1.5 whitespace-nowrap"
                onSelect={() => setConfirmDelete(true)}
              >
                <Trash2Icon /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{row.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {row.kind === "website_form"
                ? "The form and its link stop working immediately. Leads already received stay in your CRM."
                : isMeta
                  ? "New leads from this Facebook Page stop arriving, and any waiting leads are discarded. Leads already received stay in your CRM."
                  : "Google Ads can no longer send leads to this webhook. Leads already received stay in your CRM."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => run(() => deleteIntegration(slug, row.id))}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmRotate} onOpenChange={setConfirmRotate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Regenerate the {row.kind === "google_ads" ? "webhook" : "server"}{" "}
              key?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {row.kind === "google_ads"
                ? "The current key stops working immediately. Paste the new key into your Google Ads lead form."
                : "The current key stops working immediately. Update CRM_FORM_KEY on your website. Embeds and the hosted link keep working."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                run(() => rotateIntegrationSecret(slug, row.id), onSetup)
              }
            >
              Regenerate
            </AlertDialogAction>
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
      ? run(
          () => updateIntegration(slug, row.id, fd),
          () => onOpenChange(false),
        )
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
            {row
              ? `Edit ${meta.label.toLowerCase()}`
              : kind === "website_form"
                ? "Add a website form"
                : "Connect Google Ads lead forms"}
          </DialogTitle>
          <DialogDescription>
            {kind === "website_form"
              ? "Every submission becomes a lead with the source, service and branch you pick here."
              : "Leads get the source, service and branch you pick here. Use one connection per campaign to tell them apart."}
          </DialogDescription>
        </DialogHeader>
        <form
          key={row?.id ?? kind}
          onSubmit={onSubmitForm(submit)}
          className="grid gap-4 sm:grid-cols-2"
        >
          <TextField
            label="Name"
            name="name"
            required
            maxLength={80}
            defaultValue={row?.name ?? ""}
            placeholder={
              kind === "website_form"
                ? "Homepage contact form"
                : "Google Ads – Search campaign"
            }
          />
          <Field label="Lead source" htmlFor="integration-source" required>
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
              <Field
                label="Allowed websites (optional)"
                htmlFor="integration-domains"
              >
                <Input
                  id="integration-domains"
                  name="allowed_domains"
                  placeholder="example.com, shop.example.com"
                  defaultValue={row?.allowed_domains.join(", ") ?? ""}
                />
                <p className="text-xs text-muted-foreground">
                  Accept from any site if empty.
                </p>
              </Field>
              <Field
                label="Thank-you page URL (optional)"
                htmlFor="integration-redirect"
              >
                <Input
                  id="integration-redirect"
                  name="redirect_url"
                  type="url"
                  placeholder="https://example.com/thank-you"
                  defaultValue={row?.redirect_url ?? ""}
                />
                <p className="text-xs text-muted-foreground">
                  Used after submitting your own HTML form.
                </p>
              </Field>
              <Field
                label="Thank-you message (optional)"
                htmlFor="integration-success"
                className="sm:col-span-2"
              >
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

          <SubmitButton
            pending={pending}
            pendingText={
              row
                ? "Saving…"
                : kind === "website_form"
                  ? "Creating form…"
                  : "Creating webhook…"
            }
            className="sm:col-span-2"
          >
            {row
              ? "Save"
              : kind === "website_form"
                ? "Create form"
                : "Create webhook"}
          </SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
      {children}
    </div>
  );
}

function CopyRow({
  label,
  value,
  secret,
}: {
  label: string;
  value: string;
  secret?: boolean;
}) {
  const [reveal, setReveal] = useState(false);
  const shown =
    secret && !reveal
      ? `${value.slice(0, 4)}${"•".repeat(16)}${value.slice(-4)}`
      : value;
  return (
    <div className="min-w-0 space-y-1.5">
      <FieldLabel>{label}</FieldLabel>
      <div className="flex min-w-0 items-center gap-1 rounded-lg border bg-muted/40 py-1 pr-1 pl-3">
        <code
          title={secret && !reveal ? undefined : value}
          className="min-w-0 flex-1 truncate py-1 font-mono text-[13px] leading-5"
        >
          {shown}
        </code>
        {secret && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={reveal ? "Hide" : "Reveal"}
            onClick={() => setReveal((r) => !r)}
          >
            {reveal ? <EyeOffIcon /> : <EyeIcon />}
          </Button>
        )}
        <CopyButton
          value={value}
          label={`Copy ${label.toLowerCase()}`}
          compact
        />
      </div>
    </div>
  );
}

function CodeBlock({ label, code }: { label: string; code: string }) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/60 py-1 pr-1 pl-3">
        <FieldLabel>{label}</FieldLabel>
        <CopyButton
          value={code}
          label={`Copy ${label.toLowerCase()}`}
          compact
        />
      </div>
      <pre className="bg-muted/30 p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap">
        {code}
      </pre>
    </div>
  );
}

function Hint({
  tone = "info",
  children,
}: {
  tone?: "info" | "warning";
  children: React.ReactNode;
}) {
  const Icon = tone === "warning" ? ShieldAlertIcon : InfoIcon;
  return (
    <div
      className={cn(
        "flex gap-2.5 rounded-lg border p-3 text-xs leading-relaxed",
        tone === "warning"
          ? "border-amber-500/30 bg-amber-500/10"
          : "bg-muted/40 text-muted-foreground",
      )}
    >
      <Icon
        className={cn(
          "mt-px size-4 shrink-0",
          tone === "warning" ? "text-amber-500" : "text-muted-foreground",
        )}
      />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function SetupContent({
  row,
  origin,
}: {
  row: IntegrationRow;
  origin: string;
}) {
  return row.kind === "website_form" ? (
    <WebsiteFormSetup row={row} origin={origin} />
  ) : (
    <GoogleAdsSetup row={row} origin={origin} />
  );
}

type Method = "server" | "embed" | "link" | "html";

const METHODS: {
  key: Method;
  title: string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: "server",
    title: "From your server",
    hint: "Code-built sites",
    icon: ServerIcon,
  },
  {
    key: "embed",
    title: "Embed",
    hint: "Paste a ready form",
    icon: LayoutTemplateIcon,
  },
  {
    key: "link",
    title: "Share a link",
    hint: "Bio, WhatsApp, QR",
    icon: Link2Icon,
  },
  {
    key: "html",
    title: "Your own form",
    hint: "Keep your design",
    icon: FormInputIcon,
  },
];

const PLATFORMS = [
  "WordPress",
  "Elementor",
  "Wix",
  "Webflow",
  "Shopify",
  "Framer",
];

function WebsiteFormSetup({
  row,
  origin,
}: {
  row: IntegrationRow;
  origin: string;
}) {
  const [method, setMethod] = useState<Method>("server");
  const link = `${origin}/f/${row.public_id}`;
  const endpoint = `${origin}/api/v1/forms/${row.public_id}`;
  const iframe = `<iframe
  src="${link}?embed=1"
  title="${row.name.replace(/"/g, "&quot;")}"
  style="width:100%;max-width:480px;min-height:560px;border:0"
  loading="lazy"
></iframe>`;
  const html = `<form action="${endpoint}" method="POST">
  <input name="name" placeholder="Your name" required>
  <input name="phone" type="tel" placeholder="Phone number" required>
  <input name="email" type="email" placeholder="Email">
  <textarea name="message" placeholder="How can we help?"></textarea>
  <!-- spam trap: keep hidden and empty -->
  <input name="_gotcha" style="display:none" tabindex="-1" autocomplete="off">
  <button type="submit">Send</button>
</form>`;
  const server = `await fetch(process.env.CRM_FORM_URL, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-form-key": process.env.CRM_FORM_KEY,
  },
  body: JSON.stringify({ name, phone, email, message }),
});`;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-5">
      <DialogHeader className="pr-8">
        <DialogTitle>Set up “{row.name}”</DialogTitle>
        <DialogDescription>
          Choose how this form collects leads. Every option creates leads with
          source “{row.source}”.
        </DialogDescription>
      </DialogHeader>

      <div
        role="tablist"
        aria-label="Setup method"
        className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4"
      >
        {METHODS.map((m) => {
          const active = m.key === method;
          return (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMethod(m.key)}
              className={cn(
                "flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                active
                  ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                  : "hover:border-primary/40 hover:bg-muted/40",
              )}
            >
              <span
                className={cn(
                  "grid size-7 place-items-center rounded-md",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                )}
              >
                <m.icon className="size-4" />
              </span>
              <span>
                <span className="block text-sm font-medium">{m.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {m.hint}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1 pb-1"
      >
        {method === "embed" && (
          <>
            <p className="text-sm text-muted-foreground">
              Paste this code into an HTML or embed block on any page. The form
              shows your logo and project name.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map((p) => (
                <span
                  key={p}
                  className="rounded-md border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground"
                >
                  {p}
                </span>
              ))}
            </div>
            <CodeBlock label="Embed code" code={iframe} />
          </>
        )}

        {method === "link" && (
          <>
            <p className="text-sm text-muted-foreground">
              A hosted form page. Put it in your Instagram bio, WhatsApp
              messages, Google Business Profile or a QR code.
            </p>
            <CopyRow label="Form link" value={link} />
            <Button variant="outline" size="sm" asChild>
              <a href={link} target="_blank" rel="noreferrer">
                <ExternalLinkIcon /> Open form
              </a>
            </Button>
            <Hint>
              Add{" "}
              <code className="font-mono text-foreground">
                ?utm_source=instagram
              </code>{" "}
              to the link to record where people came from. It&apos;s saved in
              the lead&apos;s notes.
            </Hint>
          </>
        )}

        {method === "html" && (
          <>
            <p className="text-sm text-muted-foreground">
              Keep your form&apos;s design. Set its{" "}
              <code className="font-mono text-foreground">action</code> to this
              URL, or paste it as the webhook URL in a form plugin.
            </p>
            <CopyRow label="Form action / webhook URL" value={endpoint} />
            <CodeBlock label="HTML example" code={html} />
            <Hint>
              Recognised fields:{" "}
              <code className="font-mono text-foreground">name</code>,{" "}
              <code className="font-mono text-foreground">phone</code>,{" "}
              <code className="font-mono text-foreground">email</code>,{" "}
              <code className="font-mono text-foreground">message</code>. Any
              other field is saved in notes. Max 5 submissions per visitor every
              10 minutes.
            </Hint>
          </>
        )}

        {method === "server" && (
          <>
            <p className="text-sm text-muted-foreground">
              For sites built with code (Next.js, PHP, Node…) whose server
              already handles the form. Add these as environment variables and
              send each submission from your server.
            </p>
            <div className="grid gap-3">
              <CopyRow label="CRM_FORM_URL" value={endpoint} />
              <CopyRow label="CRM_FORM_KEY" value={row.secret} secret />
            </div>
            <CodeBlock label="Server code" code={server} />
            <Hint tone="warning">
              The key skips spam limits and the allowed-websites check. Keep it
              on your server, never in browser code. If it leaks, use{" "}
              <b>Regenerate key</b>.
            </Hint>
          </>
        )}
      </div>
    </div>
  );
}

function GoogleAdsSetup({
  row,
  origin,
}: {
  row: IntegrationRow;
  origin: string;
}) {
  const router = useRouter();
  const [pending, startRefresh] = useTransition();
  const url = `${origin}/api/v1/integrations/google-ads/${row.public_id}`;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-5">
      <DialogHeader className="pr-8">
        <DialogTitle>Connect “{row.name}” to Google Ads</DialogTitle>
        <DialogDescription>
          Takes about two minutes. You&apos;ll need edit access to the Google
          Ads account.
        </DialogDescription>
      </DialogHeader>
      <ol className="-mx-1 min-h-0 space-y-5 overflow-y-auto px-1 pb-1 text-sm">
        <Step n={1} title="Open the lead form in Google Ads">
          Assets → Lead forms → edit the form. Under{" "}
          <b>Lead delivery options</b>, choose <b>Webhook integration</b>.
        </Step>
        <Step n={2} title="Paste the webhook details">
          <div className="mt-2 grid gap-3">
            <CopyRow label="Webhook URL" value={url} />
            <CopyRow label="Key" value={row.secret} secret />
          </div>
        </Step>
        <Step n={3} title="Send test data">
          Click <b>Send test data</b> in Google Ads. Test data confirms the
          connection without creating a lead.
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {row.last_test_at ? (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CircleCheckIcon className="size-3.5" /> Test received{" "}
                {ago(row.last_test_at)}
              </span>
            ) : (
              <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                Waiting for test data
              </span>
            )}
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() => startRefresh(() => router.refresh())}
            >
              <RefreshCwIcon className={cn(pending && "animate-spin")} />
              {pending ? "Checking…" : "Check again"}
            </Button>
          </div>
        </Step>
        <Step n={4} title="Save the lead form">
          New leads arrive within seconds with name, phone and email. Answers to
          extra questions go into notes.
        </Step>
      </ol>
      <Hint>
        Google sends the campaign ID, not its name. To tell campaigns apart,
        create one connection per campaign with its own service or source.
      </Hint>
    </div>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
        {n}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <div className="font-medium">{title}</div>
        <div className="mt-0.5 text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}
