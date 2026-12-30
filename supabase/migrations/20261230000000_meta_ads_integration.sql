alter table public.lead_integrations drop constraint if exists lead_integrations_kind_check;
alter table public.lead_integrations
  add constraint lead_integrations_kind_check check (kind in ('website_form', 'google_ads', 'meta_ads'));

create table if not exists public.meta_pages (
  integration_id   uuid primary key references public.lead_integrations (id) on delete cascade,
  page_id          text not null unique check (page_id ~ '^[0-9]{1,40}$'),
  page_name        text not null,
  access_token     text not null,
  needs_reconnect  boolean not null default false,
  connected_at     timestamptz not null default now()
);

create table if not exists public.meta_pending_leads (
  leadgen_id      text primary key check (leadgen_id ~ '^[0-9]{1,40}$'),
  integration_id  uuid not null references public.lead_integrations (id) on delete cascade,
  last_error      text,
  locked_at       timestamptz,
  created_at      timestamptz not null default now()
);

create index if not exists meta_pending_leads_integration_idx
  on public.meta_pending_leads (integration_id, created_at);

alter table public.meta_pages         enable row level security;
alter table public.meta_pending_leads enable row level security;

revoke all on public.meta_pages, public.meta_pending_leads from anon, authenticated;
grant select (integration_id, page_id, page_name, needs_reconnect, connected_at) on public.meta_pages to authenticated;
grant select on public.meta_pending_leads to authenticated;
grant all on public.meta_pages, public.meta_pending_leads to service_role;

drop policy if exists "meta_pages: admins read" on public.meta_pages;
drop policy if exists "meta_pending_leads: admins read" on public.meta_pending_leads;

create policy "meta_pages: admins read" on public.meta_pages
  for select to authenticated using (
    exists (select 1 from public.lead_integrations i where i.id = integration_id and public.is_admin(i.project_id))
  );
create policy "meta_pending_leads: admins read" on public.meta_pending_leads
  for select to authenticated using (
    exists (select 1 from public.lead_integrations i where i.id = integration_id and public.is_admin(i.project_id))
  );
