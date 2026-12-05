create table if not exists public.lead_integrations (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references public.projects (id) on delete cascade,
  kind             text not null check (kind in ('website_form', 'google_ads')),
  name             text not null check (char_length(trim(name)) between 1 and 80),
  public_id        text not null unique default encode(gen_random_bytes(12), 'hex'),
  secret           text not null default encode(gen_random_bytes(24), 'hex'),
  source           text not null default 'Website' check (char_length(trim(source)) between 1 and 80),
  service_id       uuid references public.services (id) on delete set null,
  branch_id        uuid references public.branches (id) on delete set null,
  allowed_domains  text[] not null default '{}',
  success_message  text check (success_message is null or char_length(success_message) <= 500),
  redirect_url     text check (redirect_url is null or redirect_url ~* '^https?://'),
  is_active        boolean not null default true,
  lead_count       integer not null default 0,
  last_lead_at     timestamptz,
  last_test_at     timestamptz,
  created_at       timestamptz not null default now()
);

create index if not exists lead_integrations_project_idx on public.lead_integrations (project_id, created_at);

create table if not exists public.lead_integration_events (
  id              uuid primary key default gen_random_uuid(),
  integration_id  uuid not null references public.lead_integrations (id) on delete cascade,
  project_id      uuid not null references public.projects (id) on delete cascade,
  external_id     text,
  lead_id         uuid references public.leads (id) on delete set null,
  repeat          boolean not null default false,
  is_test         boolean not null default false,
  ip_hash         text,
  created_at      timestamptz not null default now(),
  unique (integration_id, external_id)
);

create index if not exists lead_integration_events_ip_idx
  on public.lead_integration_events (integration_id, ip_hash, created_at desc);

create or replace function public.lead_integration_event_stats()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_test then
    update public.lead_integrations set last_test_at = new.created_at where id = new.integration_id;
  elsif new.lead_id is not null then
    update public.lead_integrations
       set lead_count = lead_count + 1, last_lead_at = new.created_at
     where id = new.integration_id;
  end if;
  return new;
end;
$$;

drop trigger if exists lead_integration_event_stats on public.lead_integration_events;
create trigger lead_integration_event_stats
  after insert on public.lead_integration_events
  for each row execute function public.lead_integration_event_stats();

revoke execute on function public.lead_integration_event_stats() from public, anon, authenticated;

alter table public.lead_integrations       enable row level security;
alter table public.lead_integration_events enable row level security;

drop policy if exists "lead_integrations: admins read" on public.lead_integrations;
drop policy if exists "lead_integrations: admins insert" on public.lead_integrations;
drop policy if exists "lead_integrations: admins update" on public.lead_integrations;
drop policy if exists "lead_integrations: admins delete" on public.lead_integrations;
drop policy if exists "lead_integration_events: admins read" on public.lead_integration_events;

create policy "lead_integrations: admins read" on public.lead_integrations
  for select to authenticated using (public.is_admin(project_id));
create policy "lead_integrations: admins insert" on public.lead_integrations
  for insert to authenticated with check (public.is_admin(project_id));
create policy "lead_integrations: admins update" on public.lead_integrations
  for update to authenticated using (public.is_admin(project_id)) with check (public.is_admin(project_id));
create policy "lead_integrations: admins delete" on public.lead_integrations
  for delete to authenticated using (public.is_admin(project_id));

create policy "lead_integration_events: admins read" on public.lead_integration_events
  for select to authenticated using (public.is_admin(project_id));
